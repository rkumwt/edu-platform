import { createHmac, timingSafeEqual } from "node:crypto";
import { randomToken } from "../crypto.js";

/**
 * We don't use server sessions, so Passport's state store isn't available.
 * Instead `state` is a signed, expiring blob carrying what we need across
 * the Google round trip. A random nonce is also put in a short-lived
 * httpOnly cookie; the callback requires both to match. That stops login
 * CSRF (an attacker making your browser finish *their* Google login).
 */
export interface OAuthStatePayload {
  /** random, also stored in the oauth_nonce cookie */
  n: string;
  /** "login" or "link" (connect Google to the signed-in account) */
  m: "login" | "link";
  /** referral code to apply on signup */
  r?: string;
  /** where to send the browser afterwards (path on WEB_URL) */
  d: string;
  /** user to link to (mode=link) */
  u?: string;
  /** expiry, unix seconds */
  e: number;
}

export const OAUTH_STATE_TTL_SEC = 600;

export function signState(
  secret: string,
  payload: Omit<OAuthStatePayload, "n" | "e">,
  nowSec = Date.now() / 1000,
) {
  const full: OAuthStatePayload = {
    ...payload,
    n: randomToken(16),
    e: Math.floor(nowSec) + OAUTH_STATE_TTL_SEC,
  };
  const body = Buffer.from(JSON.stringify(full)).toString("base64url");
  return { state: `${body}.${mac(secret, body)}`, nonce: full.n };
}

export function verifyState(
  secret: string,
  state: unknown,
  nonce: unknown,
  nowSec = Date.now() / 1000,
): OAuthStatePayload | null {
  if (typeof state !== "string" || typeof nonce !== "string") return null;
  const [body, sig] = state.split(".");
  if (!body || !sig) return null;
  const expected = Buffer.from(mac(secret, body));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as OAuthStatePayload;
    if (payload.e < nowSec || payload.n !== nonce) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Only same-site relative paths, so `redirect` can't be used as an open redirect. */
export function safeRedirectPath(value: unknown, fallback = "/en/dashboard"): string {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return fallback;
  }
  return value.slice(0, 300);
}

function mac(secret: string, body: string): string {
  return createHmac("sha256", `oauth-state:${secret}`).update(body).digest("base64url");
}

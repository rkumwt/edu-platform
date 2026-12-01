/**
 * Browser → API: NEXT_PUBLIC_API_URL (e.g. https://api.yourdomain.com/api/v1).
 * Server (RSC / proxy) → API: API_INTERNAL_URL if set (e.g. http://api:4000/api/v1
 * inside Docker), otherwise the public URL.
 */
export const PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";

export function serverApiUrl(): string {
  // `||` not `??`: a blank `API_INTERNAL_URL=` line in .env means "not set".
  return process.env.API_INTERNAL_URL || PUBLIC_API_URL;
}

/** Cookie names set by the API (see apps/api/src/auth/auth-cookies.ts). */
export const ACCESS_COOKIE = "access_token";
export const SESSION_HINT_COOKIE = "has_session";
/** Set by the web proxy from ?ref=CODE, read by the register page (30 days). */
export const REFERRAL_COOKIE = "ref_code";

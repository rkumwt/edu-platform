import { createHash, randomBytes } from "node:crypto";

/** 256-bit random token, URL-safe. Used for refresh, verify-email and reset tokens. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/**
 * Tokens are stored as SHA-256 hashes, so a database leak doesn't leak
 * usable tokens. (Plain SHA-256 is fine here: the tokens are random and
 * high-entropy, unlike passwords, which need argon2.)
 */
export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

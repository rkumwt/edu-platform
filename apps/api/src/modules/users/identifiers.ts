import { randomInt } from "node:crypto";
import { USERNAME_REGEX } from "@repo/types";

/** No 0/O/1/I/L: codes get read aloud and typed from WhatsApp screenshots. */
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function randomFrom(alphabet: string, length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) out += alphabet[randomInt(alphabet.length)];
  return out;
}

/** ASCII letters only; Hindi names fall back to the email's local part. */
function asciiLetters(...candidates: (string | undefined)[]): string {
  for (const c of candidates) {
    const letters = (c ?? "").normalize("NFKD").replace(/[^a-zA-Z]/g, "");
    if (letters.length >= 2) return letters;
  }
  return "";
}

/**
 * Referral code like RAJESH4K: up to 6 letters of the first name + random
 * suffix. `attempt` grows the suffix so retries after a collision get more entropy.
 */
export function generateReferralCode(fullName: string, email: string, attempt = 0): string {
  const firstName = fullName.trim().split(/\s+/)[0];
  const prefix = asciiLetters(firstName, email.split("@")[0]).toUpperCase().slice(0, 6) || "RPX";
  return `${prefix}${randomFrom(CODE_ALPHABET, 2 + attempt)}`;
}

/**
 * Default username like rajesh4821 (users can change it later). Always
 * matches USERNAME_REGEX.
 */
export function generateUsername(fullName: string, email: string, attempt = 0): string {
  const firstName = fullName.trim().split(/\s+/)[0];
  let base = asciiLetters(firstName, email.split("@")[0]).toLowerCase().slice(0, 18);
  if (!base) base = "user";
  const digits = 4 + attempt;
  const suffix = String(randomInt(10 ** (digits - 1), 10 ** digits));
  const name = `${base}${suffix}`;
  return USERNAME_REGEX.test(name) ? name : `user${suffix}`;
}

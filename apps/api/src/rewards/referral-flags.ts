/** Gmail ignores dots and +tags; most providers ignore +tags. */
export function normalizeEmail(email: string): string {
  const [rawLocal = "", rawDomain = ""] = email.trim().toLowerCase().split("@");
  const domain = rawDomain === "googlemail.com" ? "gmail.com" : rawDomain;
  let local = rawLocal.split("+")[0] ?? "";
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return `${local}@${domain}`;
}

export const MANY_SIGNUPS_PER_IP = 3;

export type ReferralFlag =
  "similar_email" | "same_ip_as_referrer" | "same_device_as_referrer" | "many_signups_same_ip";

/**
 * Reasons a referral needs an admin's eye before its reward is paid.
 * None of these block signup; they only hold the reward.
 */
export function referralFlags(input: {
  refereeEmail: string;
  referrerEmail: string;
  signupIp: string | null;
  signupUserAgent: string | null;
  /** Recent sessions of the referrer. */
  referrerSessions: { ip: string | null; userAgent: string | null }[];
  /** Referral signups from the same IP in the last 24h, not counting this one. */
  recentSignupsSameIp: number;
}): ReferralFlag[] {
  const flags: ReferralFlag[] = [];
  if (normalizeEmail(input.refereeEmail) === normalizeEmail(input.referrerEmail))
    flags.push("similar_email");
  if (input.signupIp) {
    const sameIp = input.referrerSessions.filter((s) => s.ip === input.signupIp);
    if (sameIp.length) flags.push("same_ip_as_referrer");
    if (input.signupUserAgent && sameIp.some((s) => s.userAgent === input.signupUserAgent))
      flags.push("same_device_as_referrer");
    if (input.recentSignupsSameIp + 1 >= MANY_SIGNUPS_PER_IP) flags.push("many_signups_same_ip");
  }
  return flags;
}

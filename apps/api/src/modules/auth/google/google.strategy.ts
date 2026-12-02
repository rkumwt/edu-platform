import { Injectable } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { type Profile, Strategy } from "passport-google-oauth20";
import { AppConfigService } from "../../../config/app-config.service.js";

/** What we keep from Google's profile. */
export interface GoogleIdentity {
  /** Google's stable account id ("sub"). */
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
}

export function toGoogleIdentity(profile: Profile): GoogleIdentity | null {
  const email = profile.emails?.[0];
  if (!email?.value) return null;
  const raw = profile._json as { email_verified?: boolean | string } | undefined;
  // Depending on the passport-google-oauth20 version this is a boolean or "true".
  const verified: unknown = (email as { verified?: unknown }).verified ?? raw?.email_verified;
  return {
    providerAccountId: profile.id,
    email: email.value.trim().toLowerCase(),
    emailVerified: verified === true || verified === "true",
    fullName: (profile.displayName || email.value.split("@")[0] || "Student").slice(0, 80),
  };
}

/**
 * Exchanges the OAuth code for a profile; all account decisions happen in
 * AuthService. Without GOOGLE_* env vars it's constructed with placeholders
 * (passport requires values) and the Google guards answer 503 before it runs.
 */
@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, "google") {
  constructor(config: AppConfigService) {
    super({
      clientID: config.get("GOOGLE_CLIENT_ID") ?? "google-disabled",
      clientSecret: config.get("GOOGLE_CLIENT_SECRET") ?? "google-disabled",
      callbackURL: config.get("GOOGLE_CALLBACK_URL") ?? "http://localhost/google-disabled",
      scope: ["openid", "email", "profile"],
    });
  }

  validate(_accessToken: string, _refreshToken: string, profile: Profile): GoogleIdentity | false {
    // We never store Google's tokens: we only need the identity.
    return toGoogleIdentity(profile) ?? false;
  }
}

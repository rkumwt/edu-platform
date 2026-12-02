import { Injectable } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { type Request } from "express";
import { Strategy } from "passport-strategy";
import { type GoogleIdentity } from "../src/modules/auth/google/google.strategy.js";

/** code → identity "Google" returns for it. Tests fill this in. */
export const fakeGoogleAccounts = new Map<string, GoogleIdentity>();

/**
 * Stands in for passport-google-oauth20 under the same strategy name, so our
 * real guards, state signing, nonce cookie and AuthService all run.
 * - start: redirects to a fake consent URL carrying our `state`
 * - callback: `?code=` picks the identity; unknown code = user cancelled
 */
class FakeOAuthStrategy extends Strategy {
  name = "google";

  constructor(
    private readonly verify: (
      identity: GoogleIdentity,
      done: (err: unknown, user?: unknown) => void,
    ) => void,
  ) {
    super();
  }

  override authenticate(req: Request, options: { state?: string }): void {
    const code = req.query.code;
    if (typeof code !== "string") {
      return this.redirect(
        `https://accounts.google.test/consent?state=${encodeURIComponent(options.state ?? "")}`,
      );
    }
    const identity = fakeGoogleAccounts.get(code);
    if (!identity) return this.fail(401);
    this.verify(identity, (err, user) =>
      err ? this.error(err as Error) : user ? this.success(user) : this.fail(401),
    );
  }
}

@Injectable()
export class FakeGoogleStrategy extends PassportStrategy(FakeOAuthStrategy, "google") {
  validate(identity: GoogleIdentity): GoogleIdentity {
    return identity;
  }
}

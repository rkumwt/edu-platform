import { type ExecutionContext, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { referralCodeSchema } from "@repo/types";
import { type Request, type Response } from "express";
import { AppConfigService } from "../../../config/app-config.service.js";
import { AuthCookies } from "../auth-cookies.js";
import { type AuthUser } from "../auth.types.js";
import { OAUTH_STATE_TTL_SEC, safeRedirectPath, signState } from "./oauth-state.js";

export const OAUTH_NONCE_COOKIE = "oauth_nonce";
export const OAUTH_COOKIE_PATH = "/api/v1/auth/google";

abstract class GoogleGuardBase extends AuthGuard("google") {
  constructor(protected readonly config: AppConfigService) {
    super();
  }

  override canActivate(context: ExecutionContext) {
    if (!this.config.googleEnabled) {
      throw new ServiceUnavailableException({
        code: "GOOGLE_DISABLED",
        message: "Google sign-in is not configured",
      });
    }
    return super.canActivate(context);
  }
}

/**
 * GET /auth/google?ref=CODE&redirect=/hi/dashboard&mode=login|link
 *
 * Builds the signed `state`, sets the matching nonce cookie, and lets
 * Passport redirect to Google. Guards run before handlers, so this has to
 * happen here rather than in the controller. The global JwtAuthGuard has
 * already run, so req.user is set when mode=link.
 */
@Injectable()
export class GoogleStartGuard extends GoogleGuardBase {
  constructor(
    config: AppConfigService,
    private readonly cookies: AuthCookies,
  ) {
    super(config);
  }

  override getAuthenticateOptions(context: ExecutionContext) {
    const http = context.switchToHttp();
    const req = http.getRequest<Request & { user?: AuthUser }>();
    const res = http.getResponse<Response>();
    const q = req.query;

    const ref = referralCodeSchema.safeParse(q.ref);
    const mode = q.mode === "link" && req.user ? "link" : "login";
    const { state, nonce } = signState(this.config.get("JWT_ACCESS_SECRET"), {
      m: mode,
      d: safeRedirectPath(q.redirect, mode === "link" ? "/en/settings" : "/en/dashboard"),
      r: ref.success ? ref.data : undefined,
      u: mode === "link" ? req.user!.id : undefined,
    });
    res.cookie(OAUTH_NONCE_COOKIE, nonce, {
      ...this.cookies.base(),
      path: OAUTH_COOKIE_PATH,
      maxAge: OAUTH_STATE_TTL_SEC * 1000,
    });
    return { session: false, state, prompt: "select_account" };
  }
}

/**
 * GET /auth/google/callback — never throws: a cancelled consent screen or a
 * bad code sets req.oauthError so the controller can redirect to /login.
 */
@Injectable()
export class GoogleCallbackGuard extends GoogleGuardBase {
  // Explicit constructor: Nest reads injection metadata from the decorated
  // class itself, and the undecorated base class doesn't carry any.
  constructor(config: AppConfigService) {
    super(config);
  }

  // Store the Google profile on req.googleIdentity, not req.user: req.user
  // is the signed-in account (if any), needed for mode=link.
  override getAuthenticateOptions() {
    return { session: false, property: "googleIdentity" };
  }

  override handleRequest<T>(err: unknown, user: T, _info: unknown, context: ExecutionContext): T {
    const req = context.switchToHttp().getRequest<Request & { oauthError?: string }>();
    if (err || !user) req.oauthError = "GOOGLE_FAILED";
    return user;
  }
}

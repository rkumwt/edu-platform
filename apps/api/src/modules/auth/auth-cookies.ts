import { Injectable } from "@nestjs/common";
import { type CookieOptions, type Response } from "express";
import { AppConfigService } from "../../config/app-config.service.js";
import { type IssuedTokens } from "./session.service.js";

export const ACCESS_COOKIE = "access_token";
export const REFRESH_COOKIE = "refresh_token";
/** The refresh cookie is only sent to auth routes, never to the rest of the API. */
export const REFRESH_COOKIE_PATH = "/api/v1/auth";
/**
 * Not a credential: just "this browser has a refresh session". The web app's
 * proxy can't see the path-scoped refresh cookie, so when the 15-minute
 * access cookie is gone it uses this hint to choose between a silent refresh
 * and the login page.
 */
export const SESSION_HINT_COOKIE = "has_session";

/**
 * httpOnly: JS can't read the tokens (XSS can't steal them).
 * SameSite=Lax: not sent on cross-site POST/fetch, which blocks CSRF; still
 *   sent on top-level navigation (needed for the Google OAuth callback).
 *   web/admin/api share one registrable domain, so they are same-site.
 * Secure: HTTPS only (on in production).
 * Domain: ".yourdomain.com" in production so web, admin and api all see them.
 */
@Injectable()
export class AuthCookies {
  constructor(private readonly config: AppConfigService) {}

  base(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.cookieSecure,
      sameSite: "lax",
      domain: this.config.get("COOKIE_DOMAIN"),
    };
  }

  set(res: Response, tokens: IssuedTokens): void {
    res.cookie(ACCESS_COOKIE, tokens.accessToken, {
      ...this.base(),
      path: "/",
      maxAge: tokens.accessExpiresInSec * 1000,
    });
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
      ...this.base(),
      path: REFRESH_COOKIE_PATH,
      expires: tokens.refreshExpiresAt,
    });
    res.cookie(SESSION_HINT_COOKIE, "1", {
      ...this.base(),
      path: "/",
      expires: tokens.refreshExpiresAt,
    });
  }

  clear(res: Response): void {
    res.clearCookie(ACCESS_COOKIE, { ...this.base(), path: "/" });
    res.clearCookie(REFRESH_COOKIE, { ...this.base(), path: REFRESH_COOKIE_PATH });
    res.clearCookie(SESSION_HINT_COOKIE, { ...this.base(), path: "/" });
  }
}

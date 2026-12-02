import { Injectable } from "@nestjs/common";
import { type Response } from "express";
import { AuthCookies } from "../../auth/auth-cookies.js";
import { type IssuedTokens } from "../../auth/session.service.js";

export const ADMIN_ACCESS_COOKIE = "admin_access_token";
export const ADMIN_REFRESH_COOKIE = "admin_refresh_token";
export const ADMIN_REFRESH_PATH = "/api/v1/admin/auth";
export const ADMIN_SESSION_HINT_COOKIE = "admin_has_session";

/**
 * Separate cookie names from the student app: in production both apps share
 * the ".yourdomain.com" cookie domain, and a student session must never be
 * mistaken for an admin one (or the reverse). Same flags as AuthCookies.
 */
@Injectable()
export class AdminCookies {
  constructor(private readonly base: AuthCookies) {}

  set(res: Response, tokens: IssuedTokens): void {
    const opts = this.base.base();
    res.cookie(ADMIN_ACCESS_COOKIE, tokens.accessToken, {
      ...opts,
      path: "/",
      maxAge: tokens.accessExpiresInSec * 1000,
    });
    res.cookie(ADMIN_REFRESH_COOKIE, tokens.refreshToken, {
      ...opts,
      path: ADMIN_REFRESH_PATH,
      expires: tokens.refreshExpiresAt,
    });
    res.cookie(ADMIN_SESSION_HINT_COOKIE, "1", {
      ...opts,
      path: "/",
      expires: tokens.refreshExpiresAt,
    });
  }

  clear(res: Response): void {
    const opts = this.base.base();
    res.clearCookie(ADMIN_ACCESS_COOKIE, { ...opts, path: "/" });
    res.clearCookie(ADMIN_REFRESH_COOKIE, { ...opts, path: ADMIN_REFRESH_PATH });
    res.clearCookie(ADMIN_SESSION_HINT_COOKIE, { ...opts, path: "/" });
  }
}

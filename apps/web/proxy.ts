import { referralCodeSchema } from "@repo/types";
import createMiddleware from "next-intl/middleware";
import { type NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { ACCESS_COOKIE, REFERRAL_COOKIE, SESSION_HINT_COOKIE } from "./lib/api/config";
import { decideAccess } from "./lib/route-access";

const handleI18n = createMiddleware(routing);

const REFERRAL_MAX_AGE = 30 * 24 * 3600;

/**
 * Runs before every page (Next 16 "proxy", formerly middleware):
 * 1. Remember /r/CODE or ?ref=CODE in a cookie for 30 days.
 * 2. Locale routing (/ → /en, Accept-Language, hreflang Link headers).
 * 3. Optimistic auth redirects — cookie presence only; the API is the real gate.
 */
export function proxy(request: NextRequest) {
  const { pathname, search, searchParams } = request.nextUrl;

  let response = handleI18n(request);
  const isLocaleRedirect = response.status >= 300 && response.status < 400;

  if (!isLocaleRedirect) {
    const decision = decideAccess(pathname, search, {
      access: request.cookies.has(ACCESS_COOKIE),
      sessionHint: request.cookies.has(SESSION_HINT_COOKIE),
    });
    if (decision.action === "redirect") {
      response = NextResponse.redirect(new URL(decision.to, request.url));
    }
  }

  // Share links look like /r/CODE (or /hi/r/CODE); ?ref=CODE works on any page.
  const shared = /^\/(?:(?:en|hi)\/)?r\/([^/]+)\/?$/.exec(pathname)?.[1];
  const ref = referralCodeSchema.safeParse(shared ?? searchParams.get("ref"));
  if (ref.success) {
    response.cookies.set(REFERRAL_COOKIE, ref.data, {
      maxAge: REFERRAL_MAX_AGE,
      sameSite: "lax",
      path: "/",
      httpOnly: false, // the register form reads it to prefill the field
    });
  }
  return response;
}

export const config = {
  // Everything except API routes, Next internals and files with an extension.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};

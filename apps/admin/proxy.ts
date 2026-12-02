import { type NextRequest, NextResponse } from "next/server";
import { ADMIN_ACCESS_COOKIE, ADMIN_SESSION_HINT_COOKIE } from "./lib/config";
import { decideAdminAccess } from "./lib/route-access";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const to = decideAdminAccess(pathname, search, {
    access: request.cookies.has(ADMIN_ACCESS_COOKIE),
    hint: request.cookies.has(ADMIN_SESSION_HINT_COOKIE),
  });
  return to ? NextResponse.redirect(new URL(to, request.url)) : NextResponse.next();
}

export const config = { matcher: "/((?!_next|robots.txt|.*\\..*).*)" };

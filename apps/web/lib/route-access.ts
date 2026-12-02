import { routing } from "@/i18n/routing";

/** Paths (without the locale prefix) that need a signed-in user. */
export const PROTECTED_PREFIXES = [
  "/dashboard",
  "/profile",
  "/settings",
  "/onboarding",
  "/tests",
  "/attempts",
  "/results",
  "/notes",
  "/files",
  "/checkout",
  "/qr",
  "/scan",
];
/** Signed-in users are sent away from these to their dashboard. */
export const GUEST_ONLY = ["/login", "/register"];

export type AccessDecision = { action: "allow" } | { action: "redirect"; to: string };

/** Splits "/hi/dashboard/x" into locale "hi" and rest "/dashboard/x". */
export function splitLocale(pathname: string): { locale: string; rest: string } {
  const [, first, ...more] = pathname.split("/");
  if (first && (routing.locales as readonly string[]).includes(first)) {
    return { locale: first, rest: `/${more.join("/")}`.replace(/\/$/, "") || "/" };
  }
  return { locale: routing.defaultLocale, rest: pathname };
}

const matches = (rest: string, prefixes: string[]) =>
  prefixes.some((p) => rest === p || rest.startsWith(`${p}/`));

/**
 * Optimistic routing check (the API still enforces everything):
 * - protected page, access cookie present → allow
 * - protected page, only the session hint → silent refresh page, then back
 * - protected page, nothing → login, then back
 * - login/register while signed in → dashboard
 */
export function decideAccess(
  pathname: string,
  search: string,
  cookies: { access: boolean; sessionHint: boolean },
): AccessDecision {
  const { locale, rest } = splitLocale(pathname);
  if (matches(rest, PROTECTED_PREFIXES) && !cookies.access) {
    const next = encodeURIComponent(pathname + search);
    return {
      action: "redirect",
      to: cookies.sessionHint ? `/${locale}/refresh?next=${next}` : `/${locale}/login?next=${next}`,
    };
  }
  if (matches(rest, GUEST_ONLY) && cookies.access) {
    return { action: "redirect", to: `/${locale}/dashboard` };
  }
  return { action: "allow" };
}

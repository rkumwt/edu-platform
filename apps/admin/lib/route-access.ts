/** Pages reachable without an admin session. */
export const PUBLIC_PATHS = ["/login", "/invite", "/setup-2fa", "/refresh"];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Optimistic check (the API enforces everything): where should this request go? */
export function decideAdminAccess(
  pathname: string,
  search: string,
  cookies: { access: boolean; hint: boolean },
): string | null {
  if (isPublicPath(pathname)) return pathname === "/login" && cookies.access ? "/" : null;
  if (cookies.access) return null;
  const next = encodeURIComponent(pathname + search);
  return cookies.hint ? `/refresh?next=${next}` : `/login?next=${next}`;
}

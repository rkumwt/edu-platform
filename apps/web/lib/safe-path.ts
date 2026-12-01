/**
 * Only same-site relative paths are allowed as post-login redirects
 * (`?next=`), so links like /login?next=https://evil.com can't bounce
 * users off-site after they sign in.
 */
export function safeNext(value: string | null | undefined, fallback: string): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\"))
    return fallback;
  return value;
}

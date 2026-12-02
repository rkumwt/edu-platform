// `||` not `??`: blank values in .env.local mean "not set".
export const PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";
/** Student site, for showing share links (e.g. affiliate /r/CODE). */
export const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || "http://localhost:3000";

/** Cookie names set by the API for admin sessions (apps/api/src/admin/access/admin-cookies.ts). */
export const ADMIN_ACCESS_COOKIE = "admin_access_token";
export const ADMIN_SESSION_HINT_COOKIE = "admin_has_session";

import { type UserType } from "@repo/types";

/** What `@CurrentUser()` gives you on an authenticated request. */
export interface AuthUser {
  id: string;
  /** Refresh-token family id = this device's session. */
  sessionId: string;
  userType: UserType;
}

/** Client info recorded on sessions. */
export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

/** "access" = student app, "admin-access" = admin panel. Never interchangeable. */
export type AccessTokenType = "access" | "admin-access";
export type SessionAudience = "user" | "admin";

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  typ: AccessTokenType;
}

export const TOKEN_TYPE_FOR: Record<SessionAudience, AccessTokenType> = {
  user: "access",
  admin: "admin-access",
};

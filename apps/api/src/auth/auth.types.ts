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

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  typ: "access";
}

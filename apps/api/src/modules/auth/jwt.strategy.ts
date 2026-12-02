import { Injectable } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { type Request } from "express";
import { ExtractJwt, Strategy } from "passport-jwt";
import { AppConfigService } from "../../config/app-config.service.js";
import { ACCESS_COOKIE } from "./auth-cookies.js";
import { type AccessTokenPayload, type AuthUser } from "./auth.types.js";
import { SessionService } from "./session.service.js";

const fromCookie = (req: Request): string | null => {
  const value = (req.cookies as Record<string, unknown> | undefined)?.[ACCESS_COOKIE];
  return typeof value === "string" ? value : null;
};

/**
 * Reads the access token from the httpOnly cookie (browsers) or an
 * `Authorization: Bearer` header (Swagger, scripts, a future mobile app).
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, "jwt") {
  constructor(
    config: AppConfigService,
    private readonly sessions: SessionService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        fromCookie,
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      secretOrKey: config.get("JWT_ACCESS_SECRET"),
      algorithms: ["HS256"],
      ignoreExpiration: false,
    });
  }

  /** Returning null → 401. The session check makes logout/deactivation instant. */
  async validate(payload: AccessTokenPayload): Promise<AuthUser | null> {
    if (payload.typ !== "access" || !payload.sub || !payload.sid) return null;
    const user = await this.sessions.validateAccess(payload, "user");
    if (!user) return null;
    return { id: user.id, sessionId: payload.sid, userType: user.userType };
  }
}

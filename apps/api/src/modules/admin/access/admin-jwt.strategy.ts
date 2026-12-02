import { Injectable } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { type PermissionKey, SUPER_ADMIN_ROLE } from "@repo/types";
import { type Request } from "express";
import { ExtractJwt, Strategy } from "passport-jwt";
import { type AccessTokenPayload } from "../../auth/auth.types.js";
import { SessionService } from "../../auth/session.service.js";
import { AppConfigService } from "../../../config/app-config.service.js";
import { PrismaService } from "../../../prisma/prisma.service.js";
import { ADMIN_ACCESS_COOKIE } from "./admin-cookies.js";
import { type AdminPrincipal } from "./admin-principal.js";

const fromCookie = (req: Request): string | null => {
  const v = (req.cookies as Record<string, unknown> | undefined)?.[ADMIN_ACCESS_COOKIE];
  return typeof v === "string" ? v : null;
};

/**
 * Admin access tokens (typ "admin-access"). On every request it re-checks
 * the session, the admin's status and 2FA, and loads the role's permissions
 * fresh, so role changes and deactivation apply immediately.
 */
@Injectable()
export class AdminJwtStrategy extends PassportStrategy(Strategy, "admin-jwt") {
  constructor(
    config: AppConfigService,
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        fromCookie,
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      secretOrKey: config.get("JWT_ACCESS_SECRET"),
      algorithms: ["HS256"],
    });
  }

  async validate(payload: AccessTokenPayload): Promise<AdminPrincipal | null> {
    const user = await this.sessions.validateAccess(payload, "admin");
    if (!user || user.userType !== "admin") return null;
    const profile = await this.prisma.adminProfile.findUnique({
      where: { userId: user.id },
      include: {
        user: { select: { email: true } },
        role: { include: { permissions: { include: { permission: { select: { key: true } } } } } },
        examScopes: { select: { examId: true } },
      },
    });
    if (!profile || profile.status !== "active" || !profile.twoFactorEnabledAt) return null;
    return {
      userId: user.id,
      sessionId: payload.sid,
      email: profile.user.email,
      roleId: profile.roleId,
      roleName: profile.role.name,
      isSuperAdmin: profile.role.isSystem && profile.role.name === SUPER_ADMIN_ROLE,
      permissions: new Set(profile.role.permissions.map((p) => p.permission.key as PermissionKey)),
      examIds: profile.examScopes.length ? profile.examScopes.map((s) => s.examId) : null,
    };
  }
}

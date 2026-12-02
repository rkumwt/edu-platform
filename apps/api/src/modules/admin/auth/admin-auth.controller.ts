import {
  Body,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import {
  acceptInviteSchema,
  adminChangePasswordSchema,
  adminLoginSchema,
  type AdminLoginStep,
  type AdminMeDto,
  adminOtpSchema,
  type SessionInfo,
  type TwoFactorSetupDto,
  twoFactorSetupSchema,
  twoFactorVerifySchema,
} from "@repo/types";
import { type Request, type Response } from "express";
import { sha256 } from "../../auth/crypto.js";
import { requestMeta } from "../../auth/request-meta.js";
import { AuthError, SessionService } from "../../auth/session.service.js";
import { createZodDto } from "../../../common/pipes/zod-validation.pipe.js";
import { PrismaService } from "../../../prisma/prisma.service.js";
import { ADMIN_REFRESH_COOKIE, AdminCookies } from "../access/admin-cookies.js";
import { type AdminPrincipal } from "../access/admin-principal.js";
import { AdminController, AdminPublic, Audit, CurrentAdmin } from "../access/decorators.js";
import { AuditService } from "../audit/audit.service.js";
import { AdminAuthService } from "./admin-auth.service.js";

class LoginDto extends createZodDto(adminLoginSchema) {}
class OtpDto extends createZodDto(adminOtpSchema) {}
class AcceptInviteDto extends createZodDto(acceptInviteSchema) {}
class SetupDto extends createZodDto(twoFactorSetupSchema) {}
class VerifyDto extends createZodDto(twoFactorVerifySchema) {}
class ChangePasswordDto extends createZodDto(adminChangePasswordSchema) {}

const MINUTE = 60_000;

@AdminController("auth")
export class AdminAuthController {
  constructor(
    private readonly auth: AdminAuthService,
    private readonly sessions: SessionService,
    private readonly cookies: AdminCookies,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @AdminPublic()
  @Post("login")
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: MINUTE } })
  login(@Body() dto: LoginDto, @Req() req: Request): Promise<AdminLoginStep> {
    return this.auth.login(dto.email, dto.password, req);
  }

  @AdminPublic()
  @Post("login/otp")
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: MINUTE } })
  async loginOtp(
    @Body() dto: OtpDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ signedIn: true }> {
    this.cookies.set(
      res,
      await this.auth.completeLogin(dto.challengeToken, dto.code, req, requestMeta(req)),
    );
    return { signedIn: true };
  }

  @AdminPublic()
  @Get("invites/:token")
  @Throttle({ default: { limit: 20, ttl: MINUTE } })
  invitePreview(@Param("token") token: string) {
    return this.auth.invitePreview(token);
  }

  @AdminPublic()
  @Post("invites/accept")
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: MINUTE } })
  acceptInvite(@Body() dto: AcceptInviteDto, @Req() req: Request): Promise<{ setupToken: string }> {
    return this.auth.acceptInvite(dto, req);
  }

  @AdminPublic()
  @Post("2fa/setup")
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  setup(@Body() dto: SetupDto): Promise<TwoFactorSetupDto> {
    return this.auth.startTwoFactorSetup(dto.setupToken);
  }

  @AdminPublic()
  @Post("2fa/verify")
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: MINUTE } })
  async verify(
    @Body() dto: VerifyDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ signedIn: true }> {
    this.cookies.set(
      res,
      await this.auth.completeTwoFactorSetup(dto.setupToken, dto.code, req, requestMeta(req)),
    );
    return { signedIn: true };
  }

  @AdminPublic()
  @Post("refresh")
  @HttpCode(200)
  @Throttle({ default: { limit: 60, ttl: MINUTE } })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ expiresInSec: number }> {
    const raw = (req.cookies as Record<string, unknown>)[ADMIN_REFRESH_COOKIE];
    if (typeof raw !== "string") throw new AuthError("SESSION_INVALID", "Please sign in again");
    try {
      const tokens = await this.sessions.rotate(raw, requestMeta(req), "admin");
      this.cookies.set(res, tokens);
      return { expiresInSec: tokens.accessExpiresInSec };
    } catch (err) {
      if (!(
        err instanceof AuthError && (err.getResponse() as { code?: string }).code === "REFRESH_RACE"
      ))
        this.cookies.clear(res);
      throw err;
    }
  }

  /** Works with only the refresh cookie (expired access token). */
  @AdminPublic()
  @Post("logout")
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const raw = (req.cookies as Record<string, unknown>)[ADMIN_REFRESH_COOKIE];
    if (typeof raw === "string") {
      const token = await this.prisma.refreshToken.findUnique({
        where: { tokenHash: sha256(raw) },
        select: { userId: true, familyId: true, audience: true },
      });
      if (token?.audience === "admin") {
        await this.sessions.revokeSession(token.userId, token.familyId);
        await this.audit.record(
          {
            adminUserId: token.userId,
            action: "admin.logout",
            entityType: "admin",
            entityId: token.userId,
          },
          req,
        );
      }
    }
    this.cookies.clear(res);
  }

  @Get("me")
  me(@CurrentAdmin() admin: AdminPrincipal): Promise<AdminMeDto> {
    return this.auth.me(admin);
  }

  @Get("sessions")
  listSessions(@CurrentAdmin() admin: AdminPrincipal): Promise<SessionInfo[]> {
    return this.sessions.list(admin.userId, admin.sessionId, "admin");
  }

  @Delete("sessions/:id")
  @HttpCode(204)
  @Audit("admin.session_revoked", "session")
  async revokeSession(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!(await this.sessions.revokeSession(admin.userId, id))) {
      throw new NotFoundException({ code: "SESSION_NOT_FOUND", message: "Session not found" });
    }
    if (id === admin.sessionId) this.cookies.clear(res);
  }

  @Post("password")
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: MINUTE } })
  @Audit("admin.password_changed", "admin")
  async changePassword(
    @CurrentAdmin() admin: AdminPrincipal,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
  ): Promise<{ updated: true }> {
    await this.auth.changePassword(admin, dto.currentPassword, dto.newPassword, dto.code, req);
    return { updated: true };
  }
}

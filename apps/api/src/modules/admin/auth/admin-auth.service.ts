import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { type AdminLoginStep, type AdminMeDto, type TwoFactorSetupDto } from "@repo/types";
import { type Request } from "express";
import { type RequestMeta } from "../../auth/auth.types.js";
import { sha256 } from "../../auth/crypto.js";
import { PasswordService } from "../../auth/password.service.js";
import { AuthError, type IssuedTokens, SessionService } from "../../auth/session.service.js";
import { AppConfigService } from "../../../config/app-config.service.js";
import { PrismaService } from "../../../prisma/prisma.service.js";
import { UserCreationService } from "../../users/user-creation.service.js";
import { type AdminPrincipal } from "../access/admin-principal.js";
import { AuditService } from "../audit/audit.service.js";
import { SecretBox } from "./secret-box.js";
import { newTotpSecret, totpSetupInfo, verifyTotp } from "./totp.js";

type StepPurpose = "admin-challenge" | "admin-setup";
interface StepPayload {
  sub: string;
  typ: StepPurpose;
}

const CHALLENGE_TTL_SEC = 5 * 60;
const SETUP_TTL_SEC = 30 * 60;

const invalidCode = () =>
  new AuthError("INVALID_CODE", "That code is incorrect or already used. Try the next one.");

/**
 * Admin sign-in is always password + TOTP:
 *   login (password) → challengeToken → login/otp (code) → admin session
 * New admins come through an invite:
 *   invite/accept (name + password) → setupToken → 2fa/setup (QR) → 2fa/verify (code) → active + session
 * challenge/setup tokens are short-lived JWTs with their own `typ`, so they
 * can never be used as access tokens.
 */
@Injectable()
export class AdminAuthService {
  private readonly box: SecretBox;

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly jwt: JwtService,
    private readonly users: UserCreationService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
  ) {
    this.box = new SecretBox(config.get("TWO_FACTOR_ENCRYPTION_KEY"));
  }

  async login(email: string, password: string, req: Request): Promise<AdminLoginStep> {
    const user = await this.prisma.db.user.findUnique({
      where: { email },
      select: { id: true, passwordHash: true, isActive: true, userType: true, adminProfile: true },
    });
    const ok = await this.passwords.verify(user?.passwordHash, password);
    const profile = user?.adminProfile;
    if (!user || !ok || user.userType !== "admin" || !profile) {
      await this.audit.record(
        { adminUserId: null, action: "admin.login_failed", after: { email } },
        req,
      );
      throw new AuthError("INVALID_CREDENTIALS", "Incorrect email or password");
    }
    if (!user.isActive || profile.status === "deactivated") {
      await this.audit.record(
        {
          adminUserId: user.id,
          action: "admin.login_blocked",
          entityType: "admin",
          entityId: user.id,
        },
        req,
      );
      throw new ForbiddenException({
        code: "ACCOUNT_DISABLED",
        message: "This admin account is deactivated",
      });
    }
    if (!profile.twoFactorEnabledAt) {
      return { step: "setup-2fa", setupToken: await this.stepToken(user.id, "admin-setup") };
    }
    return { step: "otp", challengeToken: await this.stepToken(user.id, "admin-challenge") };
  }

  async completeLogin(
    challengeToken: string,
    code: string,
    req: Request,
    meta: RequestMeta,
  ): Promise<IssuedTokens> {
    const userId = await this.readStepToken(challengeToken, "admin-challenge");
    const profile = await this.activeProfile(userId);
    if (!profile.twoFactorSecret || !profile.twoFactorEnabledAt)
      throw new AuthError("SESSION_INVALID", "Please sign in again");
    await this.consumeCode(userId, profile.twoFactorSecret, profile.lastTotpStep, code, req);
    const tokens = await this.sessions.create(userId, meta, "admin");
    await this.prisma.adminProfile.update({ where: { userId }, data: { lastLoginAt: new Date() } });
    await this.audit.record(
      { adminUserId: userId, action: "admin.login", entityType: "admin", entityId: userId },
      req,
    );
    return tokens;
  }

  async invitePreview(rawToken: string) {
    const invite = await this.openInvite(rawToken);
    return {
      email: invite.email,
      roleName: invite.role.name,
      expiresAt: invite.expiresAt.toISOString(),
    };
  }

  /**
   * Creates (or upgrades) the account behind an invite. An existing student
   * with the same email becomes an admin; the invite link proves they own
   * the inbox, so it also verifies the email.
   */
  async acceptInvite(
    input: { token: string; fullName: string; password: string },
    req: Request,
  ): Promise<{ setupToken: string }> {
    const invite = await this.openInvite(input.token);
    const claimed = await this.prisma.adminInvite.updateMany({
      where: { id: invite.id, acceptedAt: null, revokedAt: null },
      data: { acceptedAt: new Date() },
    });
    if (claimed.count !== 1) throw invalidInvite();

    const passwordHash = await this.passwords.hash(input.password);
    const existing = await this.prisma.user.findUnique({ where: { email: invite.email } });
    if (existing?.deletedAt) {
      throw new ConflictException({
        code: "ACCOUNT_DELETED",
        message: "This email belongs to a deleted account",
      });
    }
    const userId =
      existing?.id ??
      (
        await this.users.create({
          email: invite.email,
          fullName: input.fullName,
          passwordHash,
          emailVerified: true,
        })
      ).id;

    const examIds = invite.examIds.length
      ? (
          await this.prisma.exam.findMany({
            where: { id: { in: invite.examIds } },
            select: { id: true },
          })
        ).map((e) => e.id)
      : [];

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: {
          userType: "admin",
          passwordHash,
          isActive: true,
          emailVerifiedAt: existing?.emailVerifiedAt ?? new Date(),
        },
      }),
      this.prisma.userProfile.update({ where: { userId }, data: { fullName: input.fullName } }),
      this.prisma.adminProfile.upsert({
        where: { userId },
        create: {
          userId,
          roleId: invite.roleId,
          invitedById: invite.invitedById,
          status: "invited",
        },
        // Re-invited (e.g. after deactivation): fresh 2FA, new role.
        update: {
          roleId: invite.roleId,
          invitedById: invite.invitedById,
          status: "invited",
          twoFactorSecret: null,
          twoFactorEnabledAt: null,
          lastTotpStep: null,
          deactivatedAt: null,
        },
      }),
      this.prisma.adminExamScope.deleteMany({ where: { adminUserId: userId } }),
      this.prisma.adminExamScope.createMany({
        data: examIds.map((examId) => ({ adminUserId: userId, examId })),
      }),
    ]);
    // Password set by the new admin: any older sessions (as a student) end.
    await this.sessions.revokeAll(userId);
    await this.audit.record(
      {
        adminUserId: userId,
        action: "admin.invite_accepted",
        entityType: "admin",
        entityId: userId,
        after: { roleId: invite.roleId, examIds },
      },
      req,
    );
    return { setupToken: await this.stepToken(userId, "admin-setup") };
  }

  /** Generates (or regenerates) a pending TOTP secret and returns the QR. */
  async startTwoFactorSetup(setupToken: string): Promise<TwoFactorSetupDto> {
    const userId = await this.readStepToken(setupToken, "admin-setup");
    const profile = await this.prisma.adminProfile.findUniqueOrThrow({
      where: { userId },
      include: { user: { select: { email: true } } },
    });
    if (profile.status === "deactivated")
      throw new ForbiddenException({
        code: "ACCOUNT_DISABLED",
        message: "This admin account is deactivated",
      });
    if (profile.twoFactorEnabledAt)
      throw new ConflictException({
        code: "TWO_FACTOR_ALREADY_ENABLED",
        message: "2FA is already set up",
      });
    const secret = newTotpSecret();
    await this.prisma.adminProfile.update({
      where: { userId },
      data: { twoFactorSecret: this.box.encrypt(secret) },
    });
    return {
      secret,
      ...(await totpSetupInfo(secret, this.config.get("TOTP_ISSUER"), profile.user.email)),
    };
  }

  /** Confirms the authenticator works; activates the admin and signs them in. */
  async completeTwoFactorSetup(
    setupToken: string,
    code: string,
    req: Request,
    meta: RequestMeta,
  ): Promise<IssuedTokens> {
    const userId = await this.readStepToken(setupToken, "admin-setup");
    const profile = await this.prisma.adminProfile.findUniqueOrThrow({ where: { userId } });
    if (profile.status === "deactivated")
      throw new ForbiddenException({
        code: "ACCOUNT_DISABLED",
        message: "This admin account is deactivated",
      });
    if (profile.twoFactorEnabledAt)
      throw new ConflictException({
        code: "TWO_FACTOR_ALREADY_ENABLED",
        message: "2FA is already set up",
      });
    if (!profile.twoFactorSecret)
      throw new BadRequestException({
        code: "TWO_FACTOR_NOT_STARTED",
        message: "Start 2FA setup first",
      });

    await this.consumeCode(userId, profile.twoFactorSecret, profile.lastTotpStep, code, req);
    await this.prisma.adminProfile.update({
      where: { userId },
      data: { twoFactorEnabledAt: new Date(), status: "active", lastLoginAt: new Date() },
    });
    await this.audit.record(
      { adminUserId: userId, action: "admin.2fa_enabled", entityType: "admin", entityId: userId },
      req,
    );
    return this.sessions.create(userId, meta, "admin");
  }

  async me(admin: AdminPrincipal): Promise<AdminMeDto> {
    const profile = await this.prisma.adminProfile.findUniqueOrThrow({
      where: { userId: admin.userId },
      include: {
        role: true,
        user: { select: { email: true, profile: { select: { fullName: true } } } },
      },
    });
    return {
      userId: admin.userId,
      email: profile.user.email,
      fullName: profile.user.profile?.fullName ?? profile.user.email,
      role: { id: profile.role.id, name: profile.role.name, isSystem: profile.role.isSystem },
      permissions: [...admin.permissions].sort(),
      examIds: admin.examIds ? [...admin.examIds] : null,
      twoFactorEnabled: Boolean(profile.twoFactorEnabledAt),
      lastLoginAt: profile.lastLoginAt?.toISOString() ?? null,
    };
  }

  /** Requires a fresh TOTP code too: a stolen session alone can't change the password. */
  async changePassword(
    admin: AdminPrincipal,
    current: string,
    next: string,
    code: string,
    req: Request,
  ): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: admin.userId },
      select: { passwordHash: true },
    });
    if (!(await this.passwords.verify(user.passwordHash, current))) {
      throw new BadRequestException({
        code: "WRONG_PASSWORD",
        message: "Current password is incorrect",
      });
    }
    const profile = await this.activeProfile(admin.userId);
    await this.consumeCode(admin.userId, profile.twoFactorSecret!, profile.lastTotpStep, code, req);
    await this.prisma.user.update({
      where: { id: admin.userId },
      data: { passwordHash: await this.passwords.hash(next) },
    });
    await this.sessions.revokeAll(admin.userId, admin.sessionId);
  }

  // ---------------------------------------------------------------------

  private async consumeCode(
    userId: string,
    encrypted: string,
    lastStep: bigint | null,
    code: string,
    req: Request,
  ): Promise<void> {
    const step = await verifyTotp(this.box.decrypt(encrypted), code, lastStep);
    if (step === null) {
      await this.audit.record(
        { adminUserId: userId, action: "admin.2fa_failed", entityType: "admin", entityId: userId },
        req,
      );
      throw invalidCode();
    }
    // Atomic: two requests with the same code → only one wins.
    const { count } = await this.prisma.adminProfile.updateMany({
      where: { userId, OR: [{ lastTotpStep: null }, { lastTotpStep: { lt: step } }] },
      data: { lastTotpStep: step },
    });
    if (count !== 1) throw invalidCode();
  }

  private async activeProfile(userId: string) {
    const profile = await this.prisma.adminProfile.findUnique({
      where: { userId },
      include: { user: { select: { isActive: true, deletedAt: true } } },
    });
    if (
      !profile ||
      profile.status !== "active" ||
      !profile.user.isActive ||
      profile.user.deletedAt
    ) {
      throw new ForbiddenException({
        code: "ACCOUNT_DISABLED",
        message: "This admin account is deactivated",
      });
    }
    return profile;
  }

  private async openInvite(rawToken: string) {
    const invite = await this.prisma.adminInvite.findUnique({
      where: { tokenHash: sha256(rawToken) },
      include: { role: true },
    });
    if (!invite || invite.acceptedAt || invite.revokedAt || invite.expiresAt <= new Date())
      throw invalidInvite();
    return invite;
  }

  private stepToken(userId: string, typ: StepPurpose): Promise<string> {
    const payload: StepPayload = { sub: userId, typ };
    return this.jwt.signAsync(payload, {
      expiresIn: typ === "admin-challenge" ? CHALLENGE_TTL_SEC : SETUP_TTL_SEC,
    });
  }

  private async readStepToken(token: string, typ: StepPurpose): Promise<string> {
    try {
      const payload = await this.jwt.verifyAsync<StepPayload>(token);
      if (payload.typ !== typ || !payload.sub) throw new Error("wrong type");
      return payload.sub;
    } catch {
      throw new AuthError("STEP_EXPIRED", "This sign-in step expired. Please start again.");
    }
  }
}

const invalidInvite = () =>
  new BadRequestException({
    code: "INVALID_INVITE",
    message: "This invitation is invalid, used or expired. Ask for a new one.",
  });

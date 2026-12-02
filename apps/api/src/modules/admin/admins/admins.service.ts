import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomToken, sha256 } from "../../auth/crypto.js";
import { SessionService } from "../../auth/session.service.js";
import { AppConfigService } from "../../../config/app-config.service.js";
import { MailService } from "../../../mail/mail.service.js";
import { adminInviteMail } from "../../../mail/admin-templates.js";
import { PrismaService } from "../../../prisma/prisma.service.js";
import { type AdminPrincipal } from "../access/admin-principal.js";
import {
  assertCanGrant,
  assertNotLastSuperAdmin,
  assertNotSelf,
  rolePermissionKeys,
} from "../access/admin-rules.js";

export const INVITE_TTL_MS = 48 * 3600_000;

@Injectable()
export class AdminsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly mail: MailService,
    private readonly config: AppConfigService,
  ) {}

  async list() {
    const admins = await this.prisma.adminProfile.findMany({
      include: {
        role: { select: { id: true, name: true } },
        user: { select: { email: true, publicId: true, profile: { select: { fullName: true } } } },
        examScopes: { include: { exam: { select: { id: true, name: true } } } },
      },
      orderBy: { createdAt: "asc" },
    });
    return admins.map((a) => ({
      userId: a.userId,
      email: a.user.email,
      fullName: a.user.profile?.fullName ?? a.user.email,
      role: a.role,
      status: a.status,
      twoFactorEnabled: Boolean(a.twoFactorEnabledAt),
      exams: a.examScopes.map((s) => s.exam),
      lastLoginAt: a.lastLoginAt?.toISOString() ?? null,
      createdAt: a.createdAt.toISOString(),
    }));
  }

  async listInvites() {
    const invites = await this.prisma.adminInvite.findMany({
      where: { acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      include: { role: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
    });
    return invites.map((i) => ({
      id: i.id,
      email: i.email,
      role: i.role,
      examIds: i.examIds,
      expiresAt: i.expiresAt.toISOString(),
    }));
  }

  /**
   * Emails a 48-hour link. You can only invite into a role whose permissions
   * you hold yourself. Returns the link too (shown once to the inviter, for
   * when email isn't set up yet).
   */
  async invite(
    actor: AdminPrincipal | null,
    input: { email: string; roleId: string; examIds: string[] },
  ) {
    const role = await rolePermissionKeys(this.prisma, input.roleId).catch(() => {
      throw new BadRequestException({ code: "INVALID_ROLE", message: "Role not found" });
    });
    if (actor) assertCanGrant(actor, role.keys);
    await this.assertExams(input.examIds);

    const existing = await this.prisma.user.findUnique({
      where: { email: input.email },
      include: { adminProfile: true },
    });
    if (existing?.adminProfile && existing.adminProfile.status !== "deactivated") {
      throw new ConflictException({
        code: "ALREADY_ADMIN",
        message: "This person is already an admin",
      });
    }

    const token = randomToken();
    const now = new Date();
    // One open invite per email: older ones stop working.
    await this.prisma.adminInvite.updateMany({
      where: { email: input.email, acceptedAt: null, revokedAt: null },
      data: { revokedAt: now },
    });
    const invite = await this.prisma.adminInvite.create({
      data: {
        email: input.email,
        roleId: input.roleId,
        examIds: [...new Set(input.examIds)],
        tokenHash: sha256(token),
        invitedById: actor?.userId ?? null,
        expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
      },
    });
    const url = `${this.config.get("ADMIN_URL")}/invite?token=${encodeURIComponent(token)}`;
    await this.mail.enqueue({
      to: input.email,
      ...adminInviteMail(role.name, url, actor?.email ?? null),
    });
    return { id: invite.id, email: invite.email, url, expiresAt: invite.expiresAt.toISOString() };
  }

  async revokeInvite(id: string): Promise<void> {
    const { count } = await this.prisma.adminInvite.updateMany({
      where: { id, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (!count)
      throw new NotFoundException({ code: "INVITE_NOT_FOUND", message: "Invite not found" });
  }

  async changeRole(actor: AdminPrincipal, userId: string, roleId: string) {
    assertNotSelf(actor, userId, "role");
    const target = await this.profile(userId);
    const [current, next] = await Promise.all([
      rolePermissionKeys(this.prisma, target.roleId),
      rolePermissionKeys(this.prisma, roleId),
    ]);
    // Can't touch someone above you, or lift them above you.
    assertCanGrant(actor, current.keys);
    assertCanGrant(actor, next.keys);
    if (target.roleId !== roleId) await assertNotLastSuperAdmin(this.prisma, userId);
    await this.prisma.adminProfile.update({ where: { userId }, data: { roleId } });
    return {
      before: { roleId: target.roleId, role: current.name },
      after: { roleId, role: next.name },
    };
  }

  async setExamScopes(actor: AdminPrincipal, userId: string, examIds: string[]) {
    // Narrowing your own scope is harmless, but widening it isn't; simplest
    // rule: scopes are always set by someone else.
    assertNotSelf(actor, userId, "exam access");
    const target = await this.profile(userId);
    assertCanGrant(actor, (await rolePermissionKeys(this.prisma, target.roleId)).keys);
    await this.assertExams(examIds);
    const before = (
      await this.prisma.adminExamScope.findMany({ where: { adminUserId: userId } })
    ).map((s) => s.examId);
    const unique = [...new Set(examIds)];
    await this.prisma.$transaction([
      this.prisma.adminExamScope.deleteMany({ where: { adminUserId: userId } }),
      this.prisma.adminExamScope.createMany({
        data: unique.map((examId) => ({ adminUserId: userId, examId })),
      }),
    ]);
    return { before: { examIds: before }, after: { examIds: unique } };
  }

  /** Deactivation is immediate: every session (admin and student) is revoked. */
  async deactivate(actor: AdminPrincipal, userId: string): Promise<void> {
    assertNotSelf(actor, userId, "status");
    const target = await this.profile(userId);
    assertCanGrant(actor, (await rolePermissionKeys(this.prisma, target.roleId)).keys);
    await assertNotLastSuperAdmin(this.prisma, userId);
    await this.prisma.adminProfile.update({
      where: { userId },
      data: { status: "deactivated", deactivatedAt: new Date() },
    });
    await this.sessions.revokeAll(userId);
  }

  async reactivate(actor: AdminPrincipal, userId: string): Promise<void> {
    assertNotSelf(actor, userId, "status");
    const target = await this.profile(userId);
    assertCanGrant(actor, (await rolePermissionKeys(this.prisma, target.roleId)).keys);
    if (target.status !== "deactivated")
      throw new ConflictException({
        code: "NOT_DEACTIVATED",
        message: "This admin is not deactivated",
      });
    // Back to "invited" if 2FA was never finished.
    await this.prisma.adminProfile.update({
      where: { userId },
      data: { status: target.twoFactorEnabledAt ? "active" : "invited", deactivatedAt: null },
    });
  }

  private async profile(userId: string) {
    const p = await this.prisma.adminProfile.findUnique({ where: { userId } });
    if (!p) throw new NotFoundException({ code: "ADMIN_NOT_FOUND", message: "Admin not found" });
    return p;
  }

  private async assertExams(examIds: string[]): Promise<void> {
    const unique = [...new Set(examIds)];
    if (!unique.length) return;
    const found = await this.prisma.exam.count({ where: { id: { in: unique } } });
    if (found !== unique.length)
      throw new BadRequestException({
        code: "INVALID_EXAM",
        message: "One or more exams don't exist",
      });
  }
}

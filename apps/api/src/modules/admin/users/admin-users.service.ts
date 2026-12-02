import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { SessionService } from "../../auth/session.service.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { PrismaService } from "../../../prisma/prisma.service.js";
import { uniqueTarget } from "../../../prisma/prisma-errors.js";
import { UsersService } from "../../users/users.service.js";

/** Student accounts, as seen by Support/Admin. Uses the raw client so deleted users are visible. */
@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly users: UsersService,
  ) {}

  async list(q: {
    q?: string;
    status?: "active" | "blocked" | "deleted";
    page: number;
    pageSize: number;
  }) {
    const term = q.q?.trim();
    const where: Prisma.UserWhereInput = {
      userType: "user",
      ...(q.status === "active" ? { isActive: true, deletedAt: null } : {}),
      ...(q.status === "blocked" ? { isActive: false, deletedAt: null } : {}),
      ...(q.status === "deleted" ? { deletedAt: { not: null } } : {}),
      ...(term
        ? {
            OR: [
              { email: { contains: term, mode: "insensitive" } },
              { publicId: { equals: term.toUpperCase() } },
              { profile: { username: { contains: term.toLowerCase() } } },
              { profile: { fullName: { contains: term, mode: "insensitive" } } },
              { profile: { phone: { contains: term.replace(/\D/g, "") || term } } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        include: { profile: { select: { fullName: true, username: true, district: true } } },
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    return {
      total,
      items: rows.map((u) => ({
        id: u.id,
        publicId: u.publicId,
        email: u.email,
        fullName: u.profile?.fullName ?? "",
        username: u.profile?.username ?? "",
        district: u.profile?.district ?? null,
        status: u.deletedAt ? "deleted" : u.isActive ? "active" : "blocked",
        emailVerified: Boolean(u.emailVerifiedAt),
        createdAt: u.createdAt.toISOString(),
        lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
      })),
    };
  }

  async detail(publicId: string) {
    const user = await this.byPublicId(publicId);
    const [sessions, referredCount, referredBy] = await Promise.all([
      this.prisma.refreshToken.count({
        where: {
          userId: user.id,
          audience: "user",
          revokedAt: null,
          rotatedAt: null,
          expiresAt: { gt: new Date() },
        },
      }),
      this.prisma.user.count({ where: { referredByUserId: user.id } }),
      user.referredByUserId
        ? this.prisma.user.findUnique({
            where: { id: user.referredByUserId },
            select: { publicId: true, email: true },
          })
        : null,
    ]);
    const me = user.deletedAt ? null : await this.users.getMe(user.id).catch(() => null);
    return {
      id: user.id,
      publicId: user.publicId,
      email: user.email,
      status: user.deletedAt ? "deleted" : user.isActive ? "active" : "blocked",
      userType: user.userType,
      emailVerified: Boolean(user.emailVerifiedAt),
      hasPassword: Boolean(user.passwordHash),
      linkedProviders: user.oauthAccounts.map((a) => a.provider),
      referralCode: user.referralCode,
      signupReferralCode: user.signupReferralCode,
      referredBy,
      moderation: {
        profileHiddenAt: user.profile?.hiddenAt?.toISOString() ?? null,
        profileHiddenReason: user.profile?.hiddenReason ?? null,
      },
      referredCount,
      activeSessions: sessions,
      createdAt: user.createdAt.toISOString(),
      lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
      deletedAt: user.deletedAt?.toISOString() ?? null,
      profile:
        me?.profile ??
        (user.profile
          ? { fullName: user.profile.fullName, username: user.profile.username }
          : null),
      targetExams: user.targetExams.map((t) => ({ id: t.exam.id, name: t.exam.name })),
      profileCompletion: me?.profileCompletion ?? null,
    };
  }

  async update(publicId: string, input: { fullName?: string; username?: string; email?: string }) {
    const user = await this.byPublicId(publicId);
    if (input.username && input.username !== user.profile?.username) {
      const reserved = await this.prisma.reservedUsername.findUnique({
        where: { name: input.username },
      });
      if (reserved)
        throw new ConflictException({
          code: "USERNAME_RESERVED",
          message: "That username is reserved",
        });
    }
    const before = {
      email: user.email,
      fullName: user.profile?.fullName,
      username: user.profile?.username,
    };
    try {
      await this.prisma.$transaction([
        ...(input.email && input.email !== user.email
          ? // A new address hasn't been proven yet.
            [
              this.prisma.user.update({
                where: { id: user.id },
                data: { email: input.email, emailVerifiedAt: null },
              }),
            ]
          : []),
        ...(input.fullName || input.username
          ? [
              this.prisma.userProfile.update({
                where: { userId: user.id },
                data: {
                  ...(input.fullName ? { fullName: input.fullName } : {}),
                  ...(input.username ? { username: input.username } : {}),
                },
              }),
            ]
          : []),
      ]);
    } catch (err) {
      const target = uniqueTarget(err);
      if (target?.includes("email"))
        throw new ConflictException({
          code: "EMAIL_TAKEN",
          message: "Another account uses this email",
        });
      if (target?.includes("username"))
        throw new ConflictException({ code: "USERNAME_TAKEN", message: "That username is taken" });
      throw err;
    }
    return { id: user.id, before, after: input };
  }

  /** Moderation: a hidden profile 404s publicly and is anonymous on leaderboards. */
  async setProfileHidden(
    publicId: string,
    hidden: boolean,
    reason: string | undefined,
    adminId: string,
  ) {
    const user = await this.byPublicId(publicId);
    if (!user.profile) throw new NotFoundException({ code: "NOT_FOUND", message: "No profile" });
    if (hidden && !reason)
      throw new ConflictException({ code: "REASON_REQUIRED", message: "Give a reason for hiding" });
    const before = { hiddenAt: user.profile.hiddenAt, hiddenReason: user.profile.hiddenReason };
    const p = await this.prisma.userProfile.update({
      where: { userId: user.id },
      data: hidden
        ? { hiddenAt: new Date(), hiddenReason: reason, hiddenById: adminId }
        : { hiddenAt: null, hiddenReason: null, hiddenById: null },
    });
    return { id: user.id, before, after: { hiddenAt: p.hiddenAt, hiddenReason: p.hiddenReason } };
  }

  // ---- reserved usernames ----

  listReserved(q?: string) {
    const term = q?.trim().toLowerCase();
    return this.prisma.reservedUsername.findMany({
      where: term ? { name: { contains: term } } : {},
      orderBy: { name: "asc" },
    });
  }

  async addReserved(name: string) {
    const owner = await this.prisma.userProfile.findUnique({ where: { username: name } });
    if (owner)
      throw new ConflictException({
        code: "USERNAME_TAKEN",
        message: "A student already uses this username; change theirs first",
      });
    try {
      return await this.prisma.reservedUsername.create({ data: { name } });
    } catch (err) {
      if (uniqueTarget(err))
        throw new ConflictException({ code: "ALREADY_RESERVED", message: "Already reserved" });
      throw err;
    }
  }

  async removeReserved(name: string) {
    const r = await this.prisma.reservedUsername.deleteMany({ where: { name } });
    if (r.count === 0) throw new NotFoundException({ code: "NOT_FOUND", message: "Not reserved" });
  }

  /** Blocking signs the student out everywhere immediately. */
  async setBlocked(publicId: string, blocked: boolean) {
    const user = await this.byPublicId(publicId);
    if (user.deletedAt)
      throw new ConflictException({ code: "USER_DELETED", message: "This account was deleted" });
    await this.prisma.user.update({ where: { id: user.id }, data: { isActive: !blocked } });
    if (blocked) await this.sessions.revokeAll(user.id);
    return { id: user.id, before: { isActive: user.isActive }, after: { isActive: !blocked } };
  }

  private async byPublicId(publicId: string) {
    const user = await this.prisma.user.findUnique({
      where: { publicId: publicId.toUpperCase() },
      include: {
        profile: true,
        oauthAccounts: { select: { provider: true } },
        targetExams: { include: { exam: true } },
      },
    });
    if (!user || user.userType !== "user")
      throw new NotFoundException({ code: "USER_NOT_FOUND", message: "User not found" });
    return user;
  }
}

import { BadRequestException, ConflictException, Inject, Injectable, Logger } from "@nestjs/common";
import {
  type ExamSummary,
  type MeDto,
  type OnboardingInput,
  type UpdateProfileInput,
  type UsernameAvailability,
  usernameSchema,
} from "@repo/types";
import { randomToken } from "../auth/crypto.js";
import { PasswordService } from "../auth/password.service.js";
import { SessionService } from "../auth/session.service.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { STORAGE_ADAPTER, type StorageAdapter } from "../../storage/storage.types.js";
import { processAvatar } from "./avatar.js";
import { profileCompletion } from "./profile-completion.js";
import { uniqueTarget } from "../../prisma/prisma-errors.js";

const meInclude = {
  profile: true,
  oauthAccounts: { select: { provider: true } },
  targetExams: { include: { exam: true }, orderBy: { exam: { sortOrder: "asc" } } },
} as const;

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly passwords: PasswordService,
    @Inject(STORAGE_ADAPTER) private readonly storage: StorageAdapter,
  ) {}

  async getMe(userId: string): Promise<MeDto> {
    const user = await this.prisma.db.user.findUniqueOrThrow({
      where: { id: userId },
      include: meInclude,
    });
    const p = user.profile;
    if (!p) throw new Error(`User ${userId} has no profile`);
    const targetExams: ExamSummary[] = user.targetExams.map(({ exam }) => ({
      id: exam.id,
      slug: exam.slug,
      name: exam.name,
      nameHi: exam.nameHi,
    }));
    return {
      id: user.id,
      publicId: user.publicId,
      email: user.email,
      emailVerified: Boolean(user.emailVerifiedAt),
      userType: user.userType,
      referralCode: user.referralCode,
      hasPassword: Boolean(user.passwordHash),
      linkedProviders: user.oauthAccounts.map((a) => a.provider),
      createdAt: user.createdAt.toISOString(),
      profile: {
        fullName: p.fullName,
        username: p.username,
        avatarUrl: p.avatarKey ? this.storage.getPublicUrl(p.avatarKey) : null,
        bio: p.bio,
        phone: p.phone,
        phoneVerified: Boolean(p.phoneVerifiedAt),
        qualification: p.qualification,
        district: p.district,
        city: p.city,
        preferredLanguage: p.preferredLanguage,
        onboardingCompleted: Boolean(p.onboardingCompletedAt),
        isPublic: p.isPublic,
        showScores: p.showScores,
        showDistrict: p.showDistrict,
        showOnLeaderboard: p.showOnLeaderboard,
      },
      targetExams,
      profileCompletion: profileCompletion({
        ...p,
        targetExamCount: targetExams.length,
        emailVerified: Boolean(user.emailVerifiedAt),
      }),
    };
  }

  async updateProfile(userId: string, input: UpdateProfileInput): Promise<MeDto> {
    if (input.username) await this.assertUsernameUsable(userId, input.username);
    const current = await this.prisma.userProfile.findUniqueOrThrow({
      where: { userId },
      select: { phone: true },
    });
    try {
      await this.prisma.userProfile.update({
        where: { userId },
        data: {
          ...input,
          // Changing the number invalidates its verification.
          ...(input.phone !== undefined && input.phone !== current.phone
            ? { phoneVerifiedAt: null }
            : {}),
        },
      });
    } catch (err) {
      if (uniqueTarget(err)?.includes("username")) throw usernameTaken();
      throw err;
    }
    return this.getMe(userId);
  }

  async completeOnboarding(userId: string, input: OnboardingInput): Promise<MeDto> {
    await this.replaceTargetExams(userId, input.targetExamIds);
    const profile = await this.prisma.userProfile.findUniqueOrThrow({
      where: { userId },
      select: { onboardingCompletedAt: true },
    });
    await this.prisma.userProfile.update({
      where: { userId },
      data: {
        preferredLanguage: input.preferredLanguage,
        district: input.district,
        onboardingCompletedAt: profile.onboardingCompletedAt ?? new Date(),
      },
    });
    return this.getMe(userId);
  }

  async setTargetExams(userId: string, examIds: string[]): Promise<MeDto> {
    await this.replaceTargetExams(userId, examIds);
    return this.getMe(userId);
  }

  async usernameAvailability(userId: string, raw: string): Promise<UsernameAvailability> {
    const parsed = usernameSchema.safeParse(raw);
    if (!parsed.success) return { username: raw, available: false, reason: "invalid" };
    const username = parsed.data;
    const [owner, reserved] = await Promise.all([
      this.prisma.userProfile.findUnique({ where: { username }, select: { userId: true } }),
      this.prisma.reservedUsername.findUnique({ where: { name: username } }),
    ]);
    if (owner)
      return owner.userId === userId
        ? { username, available: true }
        : { username, available: false, reason: "taken" };
    if (reserved) return { username, available: false, reason: "reserved" };
    return { username, available: true };
  }

  async setAvatar(userId: string, file: { buffer: Buffer; mimetype: string }): Promise<MeDto> {
    const webp = await processAvatar(file);
    // Random name per upload: URLs can be cached forever, and changing the
    // avatar changes the URL (no stale CDN/browser copies).
    const key = `public/avatars/${userId}/${randomToken(9)}.webp`;
    await this.storage.put(key, webp, { contentType: "image/webp" });
    const old = await this.prisma.userProfile.findUniqueOrThrow({
      where: { userId },
      select: { avatarKey: true },
    });
    await this.prisma.userProfile.update({ where: { userId }, data: { avatarKey: key } });
    if (old.avatarKey) await this.deleteQuietly(old.avatarKey);
    return this.getMe(userId);
  }

  async removeAvatar(userId: string): Promise<MeDto> {
    const old = await this.prisma.userProfile.findUniqueOrThrow({
      where: { userId },
      select: { avatarKey: true },
    });
    if (old.avatarKey) {
      await this.prisma.userProfile.update({ where: { userId }, data: { avatarKey: null } });
      await this.deleteQuietly(old.avatarKey);
    }
    return this.getMe(userId);
  }

  /**
   * Soft delete: the row stays (orders, referrals and audit history keep
   * pointing at it) but the account can't sign in and disappears from
   * public views. The email stays reserved.
   */
  async deleteAccount(userId: string, password: string | undefined): Promise<void> {
    const user = await this.prisma.db.user.findUniqueOrThrow({
      where: { id: userId },
      select: { passwordHash: true },
    });
    if (user.passwordHash && !(await this.passwords.verify(user.passwordHash, password ?? ""))) {
      throw new BadRequestException({ code: "WRONG_PASSWORD", message: "Password is incorrect" });
    }
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { deletedAt: new Date(), isActive: false },
      }),
      this.prisma.userProfile.update({
        where: { userId },
        data: { isPublic: false, showOnLeaderboard: false },
      }),
    ]);
    await this.sessions.revokeAll(userId);
  }

  private async replaceTargetExams(userId: string, examIds: string[]): Promise<void> {
    const ids = [...new Set(examIds)];
    const found = await this.prisma.exam.count({ where: { id: { in: ids }, isActive: true } });
    if (found !== ids.length) {
      throw new BadRequestException({
        code: "INVALID_EXAM",
        message: "One or more exams don't exist",
      });
    }
    await this.prisma.$transaction([
      this.prisma.userTargetExam.deleteMany({ where: { userId } }),
      this.prisma.userTargetExam.createMany({ data: ids.map((examId) => ({ userId, examId })) }),
    ]);
  }

  private async assertUsernameUsable(userId: string, username: string): Promise<void> {
    const availability = await this.usernameAvailability(userId, username);
    if (availability.reason === "reserved") {
      throw new ConflictException({
        code: "USERNAME_RESERVED",
        message: "That username isn't available",
      });
    }
    if (availability.reason === "taken") throw usernameTaken();
  }

  private async deleteQuietly(key: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch (err) {
      this.logger.warn({ err, key }, "Could not delete old avatar");
    }
  }
}

const usernameTaken = () =>
  new ConflictException({ code: "USERNAME_TAKEN", message: "That username is taken" });

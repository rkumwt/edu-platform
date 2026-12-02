import { ConflictException, Injectable } from "@nestjs/common";
import { type Language } from "@repo/types";
import { uniqueTarget } from "../../prisma/prisma-errors.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { referralFlags } from "../rewards/referral-flags.js";
import { generateReferralCode, generateUsername } from "./identifiers.js";

export interface NewUser {
  email: string;
  fullName: string;
  passwordHash?: string | null;
  emailVerified?: boolean;
  /** Code typed at signup / carried through Google OAuth state. */
  referralCode?: string;
  preferredLanguage?: Language;
  google?: { providerAccountId: string; email: string };
  /** Signup request, for referral fraud checks. */
  meta?: { ip: string | null; userAgent: string | null };
}

const MAX_ATTEMPTS = 5;

/**
 * Creates user + profile (+ Google link) in one transaction. Generated
 * username/referral code can collide; we retry with more randomness.
 */
@Injectable()
export class UserCreationService {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: NewUser) {
    const referral = await this.resolveReferral(input);

    for (let attempt = 0; ; attempt++) {
      const username = await this.freeUsername(input.fullName, input.email, attempt);
      try {
        return await this.prisma.user.create({
          data: {
            email: input.email,
            passwordHash: input.passwordHash ?? null,
            referralCode: generateReferralCode(input.fullName, input.email, attempt),
            signupReferralCode: input.referralCode ?? null,
            referredByUserId: referral?.referrerId ?? null,
            ...(referral ? { referralReceived: { create: referral } } : {}),
            emailVerifiedAt: input.emailVerified ? new Date() : null,
            profile: {
              create: {
                fullName: input.fullName,
                username,
                preferredLanguage: input.preferredLanguage ?? "en",
              },
            },
            ...(input.google
              ? {
                  oauthAccounts: {
                    create: {
                      provider: "google",
                      providerAccountId: input.google.providerAccountId,
                      email: input.google.email,
                    },
                  },
                }
              : {}),
          },
          include: { profile: true },
        });
      } catch (err) {
        const target = uniqueTarget(err);
        if (target?.includes("email")) {
          throw new ConflictException({
            code: "EMAIL_TAKEN",
            message: "An account with this email already exists. Try signing in.",
          });
        }
        if (target && attempt < MAX_ATTEMPTS) continue; // username / referral_code collision
        throw err;
      }
    }
  }

  /**
   * A user referral code → a pending referral (with fraud flags). An
   * affiliate code (or an unknown one) is kept only as signupReferralCode.
   * A deleted account's code is ignored by the soft-delete filter.
   */
  private async resolveReferral(input: NewUser) {
    if (!input.referralCode) return null;
    const referrer = await this.prisma.db.user.findUnique({
      where: { referralCode: input.referralCode },
      select: { id: true, email: true, isActive: true },
    });
    if (!referrer || !referrer.isActive || referrer.email === input.email) return null;
    const ip = input.meta?.ip ?? null;
    const userAgent = input.meta?.userAgent ?? null;
    const since = new Date(Date.now() - 30 * 86_400_000);
    const [referrerSessions, recentSignupsSameIp] = await Promise.all([
      this.prisma.refreshToken.findMany({
        where: { userId: referrer.id, createdAt: { gte: since } },
        select: { ip: true, userAgent: true },
        take: 200,
      }),
      ip
        ? this.prisma.referral.count({
            where: { signupIp: ip, createdAt: { gte: new Date(Date.now() - 86_400_000) } },
          })
        : 0,
    ]);
    const reasons = referralFlags({
      refereeEmail: input.email,
      referrerEmail: referrer.email,
      signupIp: ip,
      signupUserAgent: userAgent,
      referrerSessions,
      recentSignupsSameIp,
    });
    return {
      referrerId: referrer.id,
      codeUsed: input.referralCode,
      flags: { reasons },
      signupIp: ip,
      signupUserAgent: userAgent?.slice(0, 500) ?? null,
    };
  }

  /** Username not taken and not reserved. */
  private async freeUsername(fullName: string, email: string, attempt: number): Promise<string> {
    for (let i = 0; i < 5; i++) {
      const candidate = generateUsername(fullName, email, attempt + i);
      const [taken, reserved] = await Promise.all([
        this.prisma.userProfile.findUnique({
          where: { username: candidate },
          select: { userId: true },
        }),
        this.prisma.reservedUsername.findUnique({ where: { name: candidate } }),
      ]);
      if (!taken && !reserved) return candidate;
    }
    return generateUsername("user", email, attempt + 6);
  }
}

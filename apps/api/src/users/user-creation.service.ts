import { ConflictException, Injectable } from "@nestjs/common";
import { type Language } from "@repo/types";
import { uniqueTarget } from "../prisma/prisma-errors.js";
import { PrismaService } from "../prisma/prisma.service.js";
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
    const referrer = input.referralCode
      ? await this.prisma.db.user.findUnique({
          where: { referralCode: input.referralCode },
          select: { id: true, email: true },
        })
      : null;
    // Self-referral by the same email is impossible here (new account), but
    // a deleted account's code is ignored by the soft-delete filter above.
    const referredByUserId = referrer && referrer.email !== input.email ? referrer.id : null;

    for (let attempt = 0; ; attempt++) {
      const username = await this.freeUsername(input.fullName, input.email, attempt);
      try {
        return await this.prisma.user.create({
          data: {
            email: input.email,
            passwordHash: input.passwordHash ?? null,
            referralCode: generateReferralCode(input.fullName, input.email, attempt),
            signupReferralCode: input.referralCode ?? null,
            referredByUserId,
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

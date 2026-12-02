import { BadRequestException, Injectable } from "@nestjs/common";
import { type VerificationTokenType } from "../../generated/prisma/client.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { randomToken, sha256 } from "./crypto.js";

const TTL_MS: Record<VerificationTokenType, number> = {
  verify_email: 24 * 3600_000,
  reset_password: 3600_000,
};

/** One-time tokens sent by email. Only the hash is stored. */
@Injectable()
export class VerificationTokenService {
  constructor(private readonly prisma: PrismaService) {}

  /** Issues a new token and invalidates older unused ones of the same type. */
  async issue(userId: string, type: VerificationTokenType): Promise<string> {
    const token = randomToken();
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.verificationToken.updateMany({
        where: { userId, type, usedAt: null },
        data: { usedAt: now },
      }),
      this.prisma.verificationToken.create({
        data: {
          userId,
          type,
          tokenHash: sha256(token),
          expiresAt: new Date(now.getTime() + TTL_MS[type]),
        },
      }),
    ]);
    return token;
  }

  /** Marks the token used and returns its user id, or throws INVALID_TOKEN. */
  async consume(rawToken: string, type: VerificationTokenType): Promise<string> {
    const now = new Date();
    const token = await this.prisma.verificationToken.findUnique({
      where: { tokenHash: sha256(rawToken) },
    });
    if (!token || token.type !== type || token.usedAt || token.expiresAt <= now) {
      throw new BadRequestException({
        code: "INVALID_TOKEN",
        message: "This link is invalid or has expired. Please request a new one.",
      });
    }
    // Atomic claim so the same link can't be used twice concurrently.
    const { count } = await this.prisma.verificationToken.updateMany({
      where: { id: token.id, usedAt: null },
      data: { usedAt: now },
    });
    if (count !== 1) {
      throw new BadRequestException({
        code: "INVALID_TOKEN",
        message: "This link was already used.",
      });
    }
    return token.userId;
  }
}

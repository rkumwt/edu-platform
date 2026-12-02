import { ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service.js";

/**
 * Who may open paid content: anyone with an active subscription covering
 * the item's exam (a plan for that exam, or an all-exams plan). Free items
 * are open to everyone. Subscriptions are created by PaymentsService (paid
 * orders) or by admins (manual grants).
 */
@Injectable()
export class SubscriptionService {
  constructor(private readonly prisma: PrismaService) {}

  async hasActiveSubscription(userId: string, examId: string): Promise<boolean> {
    const now = new Date();
    const sub = await this.prisma.subscription.findFirst({
      where: {
        userId,
        status: "active",
        startsAt: { lte: now },
        endsAt: { gt: now },
        OR: [{ examId }, { examId: null }],
      },
      select: { id: true },
    });
    return !!sub;
  }

  async canAccess(
    userId: string | undefined,
    item: { examId: string; isFree: boolean },
  ): Promise<boolean> {
    if (item.isFree) return true;
    if (!userId) return false;
    return this.hasActiveSubscription(userId, item.examId);
  }

  /** Throws 401 LOGIN_REQUIRED (anonymous) or 403 SUBSCRIPTION_REQUIRED. */
  async assertAccess(
    userId: string | undefined,
    item: { examId: string; isFree: boolean },
  ): Promise<void> {
    if (await this.canAccess(userId, item)) return;
    if (!userId)
      throw new UnauthorizedException({ code: "LOGIN_REQUIRED", message: "Sign in to continue" });
    throw new ForbiddenException({
      code: "SUBSCRIPTION_REQUIRED",
      message: "This is premium content. Subscribe to unlock it.",
    });
  }
}

import { ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";

/**
 * Who may open paid content. PHASE 5 STUB: nobody has a subscription yet,
 * so only free content opens. Phase 6 replaces `hasActiveSubscription` with
 * a real check against the subscriptions table; callers don't change.
 */
@Injectable()
export class SubscriptionService {
  async hasActiveSubscription(_userId: string, _examId: string): Promise<boolean> {
    return false;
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

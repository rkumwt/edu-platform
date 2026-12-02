import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationCategory,
  type NotificationPreferences,
  type NotificationPreferencesDto,
  type PushPayload,
  type PushStatusDto,
  type PushSubscriptionInput,
} from "@repo/types";
import { generateRequestDetails } from "web-push";
import { AppConfigService } from "../../config/app-config.service.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { isAllowedPushEndpoint } from "./push-endpoint.js";

/** Drop a subscription after this many consecutive non-410 failures. */
const MAX_FAILURES = 5;
/** Undelivered messages expire at the push service after a day. */
const TTL_SEC = 24 * 3600;

export type DeliveryResult = "delivered" | "gone" | "failed";

interface StoredSubscription {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

/**
 * Self-hosted Web Push: payloads are encrypted for each browser (RFC 8291)
 * and signed with our VAPID key (RFC 8292), then POSTed straight to the
 * browser vendor's push service. No third-party notification provider.
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  get enabled(): boolean {
    return Boolean(this.config.get("VAPID_PUBLIC_KEY"));
  }

  status(): PushStatusDto {
    return { enabled: this.enabled, publicKey: this.config.get("VAPID_PUBLIC_KEY") ?? null };
  }

  private assertEnabled(): void {
    if (!this.enabled)
      throw new ServiceUnavailableException({
        code: "PUSH_DISABLED",
        message: "Push notifications are not configured on this server",
      });
  }

  /** Saves (or re-assigns) a browser subscription. One browser = one row. */
  async subscribe(userId: string, input: PushSubscriptionInput, userAgent: string | null) {
    this.assertEnabled();
    if (!isAllowedPushEndpoint(input.endpoint, this.config.isProduction)) {
      throw new BadRequestException({
        code: "PUSH_ENDPOINT_REJECTED",
        message: "This browser's push service isn't supported",
      });
    }
    const data = {
      userId,
      p256dh: input.keys.p256dh,
      auth: input.keys.auth,
      userAgent,
      failureCount: 0,
    };
    await this.prisma.pushSubscription.upsert({
      where: { endpoint: input.endpoint },
      create: { endpoint: input.endpoint, ...data },
      // A shared computer: whoever subscribed last owns the browser's endpoint.
      update: data,
    });
  }

  async unsubscribe(userId: string, endpoint: string): Promise<void> {
    await this.prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
  }

  async preferences(userId: string): Promise<NotificationPreferencesDto> {
    const [row, devices] = await Promise.all([
      this.prisma.notificationPreference.findUnique({ where: { userId } }),
      this.prisma.pushSubscription.count({ where: { userId } }),
    ]);
    return { ...pickPrefs(row ?? DEFAULT_NOTIFICATION_PREFERENCES), devices };
  }

  async updatePreferences(
    userId: string,
    prefs: NotificationPreferences,
  ): Promise<NotificationPreferencesDto> {
    await this.prisma.notificationPreference.upsert({
      where: { userId },
      create: { userId, ...prefs },
      update: prefs,
    });
    return this.preferences(userId);
  }

  /**
   * Sends to every device of a user, honouring their preference for
   * `category` (null = always, e.g. the "send me a test" button).
   */
  async sendToUser(
    userId: string,
    payload: PushPayload,
    category: NotificationCategory | null,
  ): Promise<{ delivered: number; failed: number; skipped: boolean }> {
    if (!this.enabled) return { delivered: 0, failed: 0, skipped: true };
    const user = await this.prisma.user.findFirst({
      where: { id: userId, isActive: true, deletedAt: null },
      select: { notificationPrefs: true, pushSubscriptions: true },
    });
    if (!user || user.pushSubscriptions.length === 0)
      return { delivered: 0, failed: 0, skipped: true };
    if (category && !(user.notificationPrefs ?? DEFAULT_NOTIFICATION_PREFERENCES)[category])
      return { delivered: 0, failed: 0, skipped: true };

    let delivered = 0;
    let failed = 0;
    for (const sub of user.pushSubscriptions) {
      const r = await this.deliver(sub, payload);
      if (r === "delivered") delivered++;
      else failed++;
    }
    return { delivered, failed, skipped: false };
  }

  /** One encrypted POST to one browser's push service, with cleanup. */
  async deliver(sub: StoredSubscription, payload: PushPayload): Promise<DeliveryResult> {
    if (!isAllowedPushEndpoint(sub.endpoint, this.config.isProduction)) {
      await this.prisma.pushSubscription.deleteMany({ where: { id: sub.id } });
      return "gone";
    }
    try {
      const details = generateRequestDetails(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(payload),
        {
          TTL: TTL_SEC,
          urgency: "normal",
          vapidDetails: {
            subject: this.config.get("VAPID_SUBJECT"),
            publicKey: this.config.get("VAPID_PUBLIC_KEY") ?? "",
            privateKey: this.config.get("VAPID_PRIVATE_KEY") ?? "",
          },
        },
      );
      const headers: Record<string, string> = {};
      for (const [k, v] of Object.entries(details.headers)) {
        if (k.toLowerCase() !== "content-length") headers[k] = String(v);
      }
      const res = await fetch(details.endpoint, {
        method: details.method,
        headers,
        body: details.body ? new Uint8Array(details.body) : undefined,
        signal: AbortSignal.timeout(10_000),
        redirect: "error",
      });
      if (res.ok) {
        await this.prisma.pushSubscription.update({
          where: { id: sub.id },
          data: { lastSuccessAt: new Date(), failureCount: 0 },
        });
        return "delivered";
      }
      // 404/410: the user unsubscribed or the browser dropped the subscription.
      if (res.status === 404 || res.status === 410) {
        await this.prisma.pushSubscription.deleteMany({ where: { id: sub.id } });
        return "gone";
      }
      this.logger.warn({ status: res.status, subscriptionId: sub.id }, "Push service rejected");
    } catch (err) {
      this.logger.warn({ err, subscriptionId: sub.id }, "Push delivery failed");
    }
    const updated = await this.prisma.pushSubscription.updateMany({
      where: { id: sub.id },
      data: { failureCount: { increment: 1 } },
    });
    if (updated.count) {
      await this.prisma.pushSubscription.deleteMany({
        where: { id: sub.id, failureCount: { gte: MAX_FAILURES } },
      });
    }
    return "failed";
  }
}

function pickPrefs(p: NotificationPreferences): NotificationPreferences {
  return {
    announcements: p.announcements,
    testReminders: p.testReminders,
    planExpiry: p.planExpiry,
    pointsExpiry: p.pointsExpiry,
  };
}

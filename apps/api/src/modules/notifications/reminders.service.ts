import { Injectable, Logger } from "@nestjs/common";
import { type Language, type NotificationCategory, type PushPayload } from "@repo/types";
import { Prisma } from "../../generated/prisma/client.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { planExpiryMessage, pointsExpiryMessage, testOpeningMessage } from "./reminder-messages.js";

const HOUR = 3_600_000;
/** How far ahead each reminder looks. */
export const REMINDER_WINDOWS = {
  testOpening: 24 * HOUR,
  planExpiry: 3 * 24 * HOUR,
  pointsExpiry: 7 * 24 * HOUR,
} as const;

export type ReminderKind = "test_opening" | "plan_expiry" | "points_expiry";

export interface ReminderJob {
  userId: string;
  payload: PushPayload;
  category: NotificationCategory;
}

/**
 * Finds who should get a reminder right now. Runs hourly; ReminderLog's
 * unique (kind, reference, user) makes it idempotent, so a reminder goes out
 * once even if the job runs twice or is retried.
 *
 * Only users with at least one push subscription are considered, so the
 * log isn't filled with reminders nobody could receive.
 */
@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(private readonly prisma: PrismaService) {}

  async collect(now = new Date()): Promise<ReminderJob[]> {
    const jobs = [
      ...(await this.testOpenings(now)),
      ...(await this.planExpiries(now)),
      ...(await this.pointsExpiries(now)),
    ];
    if (jobs.length) this.logger.log({ count: jobs.length }, "Reminders due");
    return jobs;
  }

  private reachable = {
    isActive: true,
    deletedAt: null,
    pushSubscriptions: { some: {} },
  } satisfies Prisma.UserWhereInput;

  /** Published tests whose window opens in the next 24h → users targeting that exam. */
  private async testOpenings(now: Date): Promise<ReminderJob[]> {
    const tests = await this.prisma.test.findMany({
      where: {
        status: "published",
        deletedAt: null,
        availableFrom: { gt: now, lte: new Date(now.getTime() + REMINDER_WINDOWS.testOpening) },
      },
      select: { id: true, title: true, availableFrom: true, examId: true },
    });
    const jobs: ReminderJob[] = [];
    for (const test of tests) {
      const users = await this.prisma.user.findMany({
        where: { ...this.reachable, targetExams: { some: { examId: test.examId } } },
        select: { id: true, profile: { select: { preferredLanguage: true } } },
      });
      for (const u of users) {
        if (!(await this.claim("test_opening", test.id, u.id))) continue;
        jobs.push({
          userId: u.id,
          category: "testReminders",
          payload: testOpeningMessage(lang(u), {
            id: test.id,
            title: test.title,
            availableFrom: test.availableFrom!,
          }),
        });
      }
    }
    return jobs;
  }

  /**
   * Active plans ending within 3 days, unless the user already has another
   * plan for the same exams that runs longer (they renewed).
   */
  private async planExpiries(now: Date): Promise<ReminderJob[]> {
    const subs = await this.prisma.subscription.findMany({
      where: {
        status: "active",
        endsAt: { gt: now, lte: new Date(now.getTime() + REMINDER_WINDOWS.planExpiry) },
        user: this.reachable,
      },
      select: {
        id: true,
        userId: true,
        examId: true,
        endsAt: true,
        plan: { select: { name: true, nameHi: true } },
        user: { select: { profile: { select: { preferredLanguage: true } } } },
      },
    });
    const jobs: ReminderJob[] = [];
    for (const s of subs) {
      const renewed = await this.prisma.subscription.count({
        where: {
          userId: s.userId,
          status: "active",
          id: { not: s.id },
          endsAt: { gt: s.endsAt },
          // An all-exams plan covers everything; otherwise it must be the same exam.
          OR: [{ examId: null }, ...(s.examId ? [{ examId: s.examId }] : [])],
        },
      });
      if (renewed) continue;
      if (!(await this.claim("plan_expiry", s.id, s.userId))) continue;
      const l = lang(s.user);
      jobs.push({
        userId: s.userId,
        category: "planExpiry",
        payload: planExpiryMessage(l, {
          subscriptionId: s.id,
          planName: l === "hi" ? s.plan.nameHi : s.plan.name,
          endsAt: s.endsAt,
        }),
      });
    }
    return jobs;
  }

  /** Point lots expiring within 7 days: one message per user covering every new lot. */
  private async pointsExpiries(now: Date): Promise<ReminderJob[]> {
    const lots = await this.prisma.pointTransaction.findMany({
      where: {
        remaining: { gt: 0 },
        expiresAt: { gt: now, lte: new Date(now.getTime() + REMINDER_WINDOWS.pointsExpiry) },
        user: this.reachable,
      },
      select: {
        id: true,
        userId: true,
        remaining: true,
        expiresAt: true,
        user: { select: { profile: { select: { preferredLanguage: true } } } },
      },
      orderBy: { expiresAt: "asc" },
    });
    const byUser = new Map<string, typeof lots>();
    for (const lot of lots) byUser.set(lot.userId, [...(byUser.get(lot.userId) ?? []), lot]);

    const jobs: ReminderJob[] = [];
    for (const [userId, userLots] of byUser) {
      const fresh: typeof lots = [];
      for (const lot of userLots) {
        if (await this.claim("points_expiry", lot.id, userId)) fresh.push(lot);
      }
      if (!fresh.length) continue;
      jobs.push({
        userId,
        category: "pointsExpiry",
        payload: pointsExpiryMessage(lang(fresh[0]!.user), {
          total: userLots.reduce((sum, l) => sum + l.remaining, 0),
          soonest: fresh[0]!.expiresAt!,
        }),
      });
    }
    return jobs;
  }

  /** True the first time (kind, ref, user) is seen; false if already reminded. */
  private async claim(kind: ReminderKind, referenceId: string, userId: string): Promise<boolean> {
    try {
      await this.prisma.reminderLog.create({ data: { kind, referenceId, userId } });
      return true;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return false;
      throw err;
    }
  }

  /** Old log rows are useless once their window has passed. */
  async prune(now = new Date()): Promise<number> {
    const { count } = await this.prisma.reminderLog.deleteMany({
      where: { createdAt: { lt: new Date(now.getTime() - 90 * 24 * HOUR) } },
    });
    return count;
  }
}

function lang(u: { profile: { preferredLanguage: Language } | null }): Language {
  return u.profile?.preferredLanguage ?? "en";
}

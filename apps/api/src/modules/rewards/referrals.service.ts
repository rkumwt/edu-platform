import { ConflictException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import {
  type ReferralCodeInfoDto,
  type ReferralStatus,
  type ReferralSummaryDto,
  type RewardSettings,
} from "@repo/types";
import { type Prisma } from "../../generated/prisma/client.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { PointsService } from "./points.service.js";
import { SettingsService } from "./settings.service.js";

type Tx = Prisma.TransactionClient;
const DAY = 86_400_000;
const reasonsOf = (flags: Prisma.JsonValue): string[] =>
  ((flags as { reasons?: string[] } | null)?.reasons ?? []).filter(Boolean);
const firstName = (full: string | null | undefined) =>
  (full ?? "").trim().split(/\s+/)[0] || "A friend";
const notFound = () => new NotFoundException({ code: "NOT_FOUND", message: "Referral not found" });

export interface FirstPurchaseDiscount {
  code: string;
  kind: "referral" | "affiliate";
  percent: number;
}

/**
 * Referral lifecycle:
 *   signup with a code → pending (fraud flags recorded)
 *   referee's first order paid → qualified, reward held until hold_until
 *   hold passed (and flags approved, if any) → rewarded: points credited
 *   qualifying order refunded → rejected (and an already-paid reward taken back)
 */
@Injectable()
export class ReferralsService {
  private readonly logger = new Logger(ReferralsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly points: PointsService,
    private readonly settings: SettingsService,
  ) {}

  /** The referee's first-purchase discount, if they have one left. */
  async firstPurchaseDiscount(
    userId: string,
    s: RewardSettings,
  ): Promise<FirstPurchaseDiscount | null> {
    const prior = await this.prisma.order.count({
      where: { userId, status: { in: ["paid", "refunded"] } },
    });
    if (prior > 0) return null;
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { signupReferralCode: true, referralReceived: true },
    });
    const r = user.referralReceived;
    if (r && r.status !== "rejected") {
      return s.referee_discount_percent > 0
        ? { code: r.codeUsed, kind: "referral", percent: s.referee_discount_percent }
        : null;
    }
    if (!r && user.signupReferralCode) {
      const a = await this.prisma.affiliate.findFirst({
        where: { code: user.signupReferralCode, isActive: true },
      });
      if (a && a.refereeDiscountPercent > 0)
        return { code: a.code, kind: "affiliate", percent: a.refereeDiscountPercent };
    }
    return null;
  }

  /** Inside the fulfilment transaction: the referee's first paid order qualifies the referral. */
  async qualify(tx: Tx, order: { id: string; userId: string; paidAt: Date }, s: RewardSettings) {
    const referral = await tx.referral.findUnique({ where: { refereeId: order.userId } });
    if (!referral || referral.status !== "pending") return;
    const paidBefore = await tx.order.count({
      where: { userId: order.userId, status: { in: ["paid", "refunded"] }, id: { not: order.id } },
    });
    if (paidBefore > 0) return;
    await tx.referral.update({
      where: { id: referral.id },
      data: {
        status: "qualified",
        qualifiedOrderId: order.id,
        rewardPoints: s.referral_reward_points,
        holdUntil: new Date(order.paidAt.getTime() + s.referral_hold_days * DAY),
      },
    });
  }

  /** Inside the refund transaction: no reward for a refunded order. */
  async onOrderRefunded(tx: Tx, orderId: string) {
    const referral = await tx.referral.findUnique({ where: { qualifiedOrderId: orderId } });
    if (!referral) return;
    if (referral.status === "qualified") {
      await tx.referral.update({
        where: { id: referral.id },
        data: { status: "rejected", rejectReason: "Qualifying order was refunded" },
      });
    } else if (referral.status === "rewarded") {
      const lots = await tx.pointTransaction.findMany({
        where: { referenceId: referral.id, source: "referral", type: "earn" },
        select: { id: true },
      });
      const taken = await this.points.clawback(
        tx,
        referral.referrerId,
        lots.map((l) => l.id),
        "Referral reward reversed: the order was refunded",
      );
      await tx.referral.update({
        where: { id: referral.id },
        data: {
          status: "rejected",
          rejectReason: `Order refunded after reward; ${taken} points taken back`,
        },
      });
    }
  }

  /** Hourly: pay out referrals whose hold has passed (flagged ones only once approved). */
  async releaseDue(now = new Date()): Promise<number> {
    const due = await this.prisma.referral.findMany({
      where: { status: "qualified", holdUntil: { lte: now } },
      select: { id: true, flags: true, reviewedAt: true },
      take: 500,
    });
    let released = 0;
    for (const r of due) {
      if (reasonsOf(r.flags).length && !r.reviewedAt) continue;
      if (await this.release(r.id)) released++;
    }
    return released;
  }

  private async release(id: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      // Claim it first: a concurrent run gets count 0 and stops.
      const claimed = await tx.referral.updateMany({
        where: { id, status: "qualified" },
        data: { status: "rewarded", rewardedAt: new Date() },
      });
      if (claimed.count === 0) return false;
      const r = await tx.referral.findUniqueOrThrow({
        where: { id },
        include: { referee: { select: { profile: { select: { fullName: true } } } } },
      });
      if (r.rewardPoints && r.rewardPoints > 0) {
        await this.points.credit(tx, {
          userId: r.referrerId,
          points: r.rewardPoints,
          type: "earn",
          source: "referral",
          referenceId: r.id,
          note: `Referral reward: ${firstName(r.referee.profile?.fullName)} joined`,
        });
      }
      return true;
    });
  }

  // ---- admin --------------------------------------------------------------

  async approve(id: string, adminId: string, note: string) {
    const r = await this.prisma.referral.findUnique({ where: { id } });
    if (!r) throw notFound();
    if (r.status !== "pending" && r.status !== "qualified")
      throw new ConflictException({
        code: "REFERRAL_CLOSED",
        message: `This referral is already ${r.status}`,
      });
    const before = { status: r.status, reviewedAt: r.reviewedAt };
    await this.prisma.referral.update({
      where: { id },
      data: { reviewedAt: new Date(), reviewedById: adminId, rejectReason: null },
    });
    if (r.status === "qualified" && r.holdUntil && r.holdUntil <= new Date())
      await this.release(id);
    this.logger.log({ id, adminId, note }, "Referral approved");
    return { before, after: await this.prisma.referral.findUniqueOrThrow({ where: { id } }) };
  }

  async reject(id: string, adminId: string, note: string) {
    const r = await this.prisma.referral.findUnique({ where: { id } });
    if (!r) throw notFound();
    if (r.status !== "pending" && r.status !== "qualified")
      throw new ConflictException({
        code: "REFERRAL_CLOSED",
        message: `This referral is already ${r.status}`,
      });
    const after = await this.prisma.referral.update({
      where: { id },
      data: {
        status: "rejected",
        rejectReason: note,
        reviewedAt: new Date(),
        reviewedById: adminId,
      },
    });
    return { before: { status: r.status }, after };
  }

  async adminList(q: {
    status?: ReferralStatus;
    flagged?: boolean;
    q?: string;
    page: number;
    pageSize: number;
  }) {
    const term = q.q?.trim();
    const userMatch = (t: string): Prisma.UserWhereInput => ({
      OR: [{ email: { contains: t, mode: "insensitive" } }, { publicId: t.toUpperCase() }],
    });
    const where: Prisma.ReferralWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.flagged === true ? { NOT: { flags: { path: ["reasons"], equals: [] } } } : {}),
      ...(q.flagged === false ? { flags: { path: ["reasons"], equals: [] } } : {}),
      ...(term
        ? {
            OR: [
              { codeUsed: term.toUpperCase() },
              { referrer: userMatch(term) },
              { referee: userMatch(term) },
            ],
          }
        : {}),
    };
    const person = {
      select: { email: true, publicId: true, profile: { select: { fullName: true } } },
    };
    const [total, items] = await Promise.all([
      this.prisma.referral.count({ where }),
      this.prisma.referral.findMany({
        where,
        include: {
          referrer: person,
          referee: person,
          qualifiedOrder: { select: { id: true, receiptNo: true, amountPaise: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    return {
      total,
      items: items.map((r) => ({ ...r, flagged: reasonsOf(r.flags).length > 0 })),
    };
  }

  // ---- student ------------------------------------------------------------

  async summary(userId: string): Promise<ReferralSummaryDto> {
    const s = await this.settings.rewards();
    const [user, grouped, earned, recent] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { referralCode: true } }),
      this.prisma.referral.groupBy({ by: ["status"], where: { referrerId: userId }, _count: true }),
      this.prisma.pointTransaction.aggregate({
        where: { userId, source: "referral", type: "earn" },
        _sum: { points: true },
      }),
      this.prisma.referral.findMany({
        where: { referrerId: userId },
        orderBy: { createdAt: "desc" },
        take: 20,
        include: { referee: { select: { profile: { select: { fullName: true } } } } },
      }),
    ]);
    const count = (st: ReferralStatus) => grouped.find((g) => g.status === st)?._count ?? 0;
    return {
      code: user.referralCode,
      path: `/r/${user.referralCode}`,
      rewardPoints: s.referral_reward_points,
      refereeDiscountPercent: s.referee_discount_percent,
      holdDays: s.referral_hold_days,
      stats: {
        signedUp: grouped.reduce((n, g) => n + g._count, 0),
        qualified: count("qualified"),
        rewarded: count("rewarded"),
        pointsEarned: earned._sum.points ?? 0,
      },
      // Referees are shown by first name only.
      recent: recent.map((r) => ({
        name: firstName(r.referee.profile?.fullName),
        status: r.status,
        joinedAt: r.createdAt.toISOString(),
        rewardPoints: r.status === "rewarded" ? r.rewardPoints : null,
      })),
    };
  }

  /** Public: who's behind a code (first name only) and the discount it gives. */
  async codeInfo(code: string): Promise<ReferralCodeInfoDto> {
    const upper = code.trim().toUpperCase();
    const s = await this.settings.rewards();
    const user = await this.prisma.db.user.findUnique({
      where: { referralCode: upper },
      select: { isActive: true, profile: { select: { fullName: true } } },
    });
    if (user?.isActive)
      return {
        code: upper,
        kind: "referral",
        name: firstName(user.profile?.fullName),
        discountPercent: s.referee_discount_percent,
      };
    const a = await this.prisma.affiliate.findFirst({ where: { code: upper, isActive: true } });
    if (a)
      return {
        code: upper,
        kind: "affiliate",
        name: a.name,
        discountPercent: a.refereeDiscountPercent,
      };
    throw new NotFoundException({
      code: "CODE_NOT_FOUND",
      message: "This invite code isn't valid",
    });
  }
}

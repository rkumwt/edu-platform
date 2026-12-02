import { BadRequestException, ConflictException, Injectable, Logger } from "@nestjs/common";
import {
  type PointSource,
  type PointsSummaryDto,
  type PointTransactionDto,
  type PointTxType,
} from "@repo/types";
import { type Prisma } from "../../generated/prisma/client.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { SettingsService } from "./settings.service.js";

type Tx = Prisma.TransactionClient;
export interface Allocation {
  lotId: string;
  points: number;
}

const DAY = 86_400_000;
const EXPIRING_WINDOW_DAYS = 30;
/** Reserved points on an unpaid order go back after this long. */
export const ABANDONED_ORDER_MS = 2 * 3600_000;

const unexpired = (now: Date): Prisma.PointTransactionWhereInput => ({
  OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
});

/**
 * The points ledger. Every change is a row; positive rows are lots spent
 * soonest-expiry-first. All writes for one user are serialised with a
 * transaction-scoped advisory lock, so concurrent checkouts can't overspend.
 * Points are never convertible to cash.
 */
@Injectable()
export class PointsService {
  private readonly logger = new Logger(PointsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async lock(tx: Tx, userId: string): Promise<void> {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${userId}, 7))`;
  }

  async balance(userId: string, db: Tx | PrismaService = this.prisma, now = new Date()) {
    const r = await db.pointTransaction.aggregate({
      where: { userId, remaining: { gt: 0 }, ...unexpired(now) },
      _sum: { remaining: true },
    });
    return r._sum.remaining ?? 0;
  }

  /** Adds a lot. Expiry defaults to points_expiry_days from now. */
  async credit(
    tx: Tx,
    input: {
      userId: string;
      points: number;
      type: Extract<PointTxType, "earn" | "admin_adjust">;
      source: PointSource;
      referenceId?: string | null;
      note?: string | null;
      createdById?: string | null;
      expiresAt?: Date;
    },
  ) {
    if (input.points <= 0) throw new Error("credit needs positive points");
    await this.lock(tx, input.userId);
    const { points_expiry_days } = await this.settings.rewards();
    return tx.pointTransaction.create({
      data: {
        userId: input.userId,
        points: input.points,
        remaining: input.points,
        type: input.type,
        source: input.source,
        referenceId: input.referenceId ?? null,
        note: input.note ?? null,
        createdById: input.createdById ?? null,
        expiresAt: input.expiresAt ?? new Date(Date.now() + points_expiry_days * DAY),
      },
    });
  }

  /**
   * Spends points FIFO by expiry. Throws INSUFFICIENT_POINTS unless
   * `allowPartial`, in which case it takes what's there (possibly nothing → null).
   */
  async debit(
    tx: Tx,
    input: {
      userId: string;
      points: number;
      type: Extract<PointTxType, "redeem" | "admin_adjust">;
      source: PointSource;
      referenceId?: string | null;
      note?: string | null;
      createdById?: string | null;
      allowPartial?: boolean;
    },
  ) {
    if (input.points <= 0) throw new Error("debit needs positive points");
    await this.lock(tx, input.userId);
    const now = new Date();
    const lots = await tx.pointTransaction.findMany({
      where: { userId: input.userId, remaining: { gt: 0 }, ...unexpired(now) },
      orderBy: [{ expiresAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
      select: { id: true, remaining: true },
    });
    const available = lots.reduce((s, l) => s + l.remaining, 0);
    if (available < input.points && !input.allowPartial)
      throw new ConflictException({
        code: "INSUFFICIENT_POINTS",
        message: `Only ${available} points available`,
      });
    let left = Math.min(input.points, available);
    if (left === 0) return null;
    const allocations: Allocation[] = [];
    for (const lot of lots) {
      if (left === 0) break;
      const take = Math.min(lot.remaining, left);
      allocations.push({ lotId: lot.id, points: take });
      await tx.pointTransaction.update({
        where: { id: lot.id },
        data: { remaining: { decrement: take } },
      });
      left -= take;
    }
    const total = allocations.reduce((s, a) => s + a.points, 0);
    return tx.pointTransaction.create({
      data: {
        userId: input.userId,
        points: -total,
        type: input.type,
        source: input.source,
        referenceId: input.referenceId ?? null,
        note: input.note ?? null,
        createdById: input.createdById ?? null,
        allocations: allocations as unknown as Prisma.InputJsonValue,
      },
    });
  }

  /**
   * Puts a debit back into the lots it came from (once). Lots that expired
   * meanwhile get their points back too, and the nightly job expires them.
   */
  async reverse(tx: Tx, debitId: string, note: string) {
    const debit = await tx.pointTransaction.findUniqueOrThrow({ where: { id: debitId } });
    await this.lock(tx, debit.userId);
    const fresh = await tx.pointTransaction.findUniqueOrThrow({ where: { id: debitId } });
    if (fresh.points >= 0 || fresh.reversedAt) return null;
    const allocations = (fresh.allocations ?? []) as unknown as Allocation[];
    for (const a of allocations)
      await tx.pointTransaction.update({
        where: { id: a.lotId },
        data: { remaining: { increment: a.points } },
      });
    await tx.pointTransaction.update({ where: { id: fresh.id }, data: { reversedAt: new Date() } });
    return tx.pointTransaction.create({
      data: {
        userId: fresh.userId,
        points: -fresh.points,
        type: "refund",
        source: fresh.source,
        referenceId: fresh.referenceId,
        note,
        allocations: allocations as unknown as Prisma.InputJsonValue,
      },
    });
  }

  /** Returns the points an order reserved, if they're still out. */
  async reverseOrderRedemption(tx: Tx, orderId: string, note: string): Promise<number> {
    const debit = await tx.pointTransaction.findFirst({
      where: { referenceId: orderId, type: "redeem", reversedAt: null },
      orderBy: { createdAt: "desc" },
    });
    if (!debit) return 0;
    const back = await this.reverse(tx, debit.id, note);
    return back?.points ?? 0;
  }

  /** Takes back what's left of specific lots (e.g. a referral reward). Spent points stay spent. */
  async clawback(tx: Tx, userId: string, lotIds: string[], note: string): Promise<number> {
    if (!lotIds.length) return 0;
    await this.lock(tx, userId);
    const lots = await tx.pointTransaction.findMany({
      where: { id: { in: lotIds }, userId, remaining: { gt: 0 } },
    });
    const allocations = lots.map((l) => ({ lotId: l.id, points: l.remaining }));
    const total = allocations.reduce((s, a) => s + a.points, 0);
    if (total === 0) return 0;
    for (const l of lots)
      await tx.pointTransaction.update({ where: { id: l.id }, data: { remaining: 0 } });
    await tx.pointTransaction.create({
      data: {
        userId,
        points: -total,
        type: "refund",
        source: lots[0]!.source,
        referenceId: lots[0]!.referenceId,
        note,
        allocations: allocations as unknown as Prisma.InputJsonValue,
      },
    });
    return total;
  }

  /** Nightly: one `expire` row per user for every lot past its expiry. */
  async expireDue(now = new Date()): Promise<number> {
    let expired = 0;
    for (;;) {
      const users = await this.prisma.pointTransaction.findMany({
        where: { remaining: { gt: 0 }, expiresAt: { lte: now } },
        distinct: ["userId"],
        select: { userId: true },
        take: 200,
      });
      if (!users.length) return expired;
      for (const { userId } of users) {
        expired += await this.prisma.$transaction(async (tx) => {
          await this.lock(tx, userId);
          const lots = await tx.pointTransaction.findMany({
            where: { userId, remaining: { gt: 0 }, expiresAt: { lte: now } },
          });
          const total = lots.reduce((s, l) => s + l.remaining, 0);
          if (total === 0) return 0;
          await tx.pointTransaction.updateMany({
            where: { id: { in: lots.map((l) => l.id) } },
            data: { remaining: 0 },
          });
          await tx.pointTransaction.create({
            data: {
              userId,
              points: -total,
              type: "expire",
              source: lots[0]!.source,
              note: `${total} points expired`,
              allocations: lots.map((l) => ({
                lotId: l.id,
                points: l.remaining,
              })) as unknown as Prisma.InputJsonValue,
            },
          });
          return total;
        });
      }
    }
  }

  /**
   * Points reserved by orders nobody paid for go back after a while. If the
   * payment still arrives later, fulfilment re-reserves what it can.
   */
  async releaseAbandoned(now = new Date()): Promise<number> {
    const stale = await this.prisma.order.findMany({
      where: {
        status: "created",
        pointsUsed: { gt: 0 },
        pointsReleasedAt: null,
        createdAt: { lt: new Date(now.getTime() - ABANDONED_ORDER_MS) },
      },
      select: { id: true },
      take: 500,
    });
    let released = 0;
    for (const { id } of stale) {
      released += await this.prisma.$transaction(async (tx) => {
        const [row] = await tx.$queryRaw<{ status: string; points_released_at: Date | null }[]>`
          SELECT status, points_released_at FROM orders WHERE id = ${id}::uuid FOR UPDATE`;
        if (row?.status !== "created" || row.points_released_at) return 0;
        const back = await this.reverseOrderRedemption(tx, id, "Order not completed");
        await tx.order.update({ where: { id }, data: { pointsReleasedAt: now } });
        return back;
      });
    }
    return released;
  }

  // ---- reads --------------------------------------------------------------

  async summary(userId: string): Promise<PointsSummaryDto> {
    const now = new Date();
    const s = await this.settings.rewards();
    const [balance, soon] = await Promise.all([
      this.balance(userId, this.prisma, now),
      this.prisma.pointTransaction.findMany({
        where: {
          userId,
          remaining: { gt: 0 },
          expiresAt: { gt: now, lte: new Date(now.getTime() + EXPIRING_WINDOW_DAYS * DAY) },
        },
        orderBy: { expiresAt: "asc" },
        select: { remaining: true, expiresAt: true },
      }),
    ]);
    // One entry per day.
    const byDay = new Map<string, { points: number; expiresAt: string }>();
    for (const l of soon) {
      const day = l.expiresAt!.toISOString().slice(0, 10);
      const e = byDay.get(day);
      if (e) e.points += l.remaining;
      else byDay.set(day, { points: l.remaining, expiresAt: l.expiresAt!.toISOString() });
    }
    return {
      balance,
      expiringSoon: [...byDay.values()],
      pointValuePaise: s.point_value_paise,
      maxRedeemPercent: s.max_redeem_percent,
    };
  }

  async history(userId: string, page: number, pageSize: number) {
    const where = { userId };
    const [total, rows] = await Promise.all([
      this.prisma.pointTransaction.count({ where }),
      this.prisma.pointTransaction.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { total, items: rows.map(toPointTxDto) };
  }

  // ---- admin --------------------------------------------------------------

  async adjust(adminId: string, input: { user: string; points: number; note: string }) {
    const user = await this.prisma.db.user.findFirst({
      where: {
        OR: [{ publicId: input.user.toUpperCase() }, { email: input.user.toLowerCase() }],
        userType: "user",
      },
      select: { id: true, email: true, publicId: true },
    });
    if (!user)
      throw new BadRequestException({
        code: "USER_NOT_FOUND",
        message: "No student with that ID or email",
      });
    const tx = await this.prisma.$transaction(async (t) => {
      const common = {
        userId: user.id,
        type: "admin_adjust" as const,
        source: "admin" as const,
        note: input.note,
        createdById: adminId,
      };
      return input.points > 0
        ? this.credit(t, { ...common, points: input.points })
        : this.debit(t, { ...common, points: -input.points });
    });
    this.logger.log({ adminId, userId: user.id, points: input.points }, "Points adjusted");
    return { user, transaction: tx, balance: await this.balance(user.id) };
  }

  async adminLookup(term: string, page: number, pageSize: number) {
    const user = await this.prisma.db.user.findFirst({
      where: {
        OR: [{ publicId: term.toUpperCase() }, { email: term.toLowerCase() }],
        userType: "user",
      },
      select: { id: true, email: true, publicId: true, profile: { select: { fullName: true } } },
    });
    if (!user)
      throw new BadRequestException({
        code: "USER_NOT_FOUND",
        message: "No student with that ID or email",
      });
    const [summary, history] = await Promise.all([
      this.summary(user.id),
      this.history(user.id, page, pageSize),
    ]);
    return { user, summary, history };
  }
}

export function toPointTxDto(t: {
  id: string;
  points: number;
  type: PointTxType;
  source: PointSource;
  note: string | null;
  expiresAt: Date | null;
  createdAt: Date;
}): PointTransactionDto {
  return {
    id: t.id,
    points: t.points,
    type: t.type,
    source: t.source,
    note: t.note,
    expiresAt: t.expiresAt?.toISOString() ?? null,
    createdAt: t.createdAt.toISOString(),
  };
}

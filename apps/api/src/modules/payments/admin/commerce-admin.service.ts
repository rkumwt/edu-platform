import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { type OrderStatus } from "@repo/types";
import { type Prisma } from "../../../generated/prisma/client.js";
import { PrismaService } from "../../../prisma/prisma.service.js";
import { subscriptionWindow } from "../pricing.js";

const DAY = 86_400_000;

@Injectable()
export class CommerceAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async orders(q: {
    status?: OrderStatus;
    q?: string;
    from?: string;
    to?: string;
    page: number;
    pageSize: number;
  }) {
    const term = q.q?.trim();
    const where: Prisma.OrderWhereInput = {
      ...(q.status ? { status: q.status } : { status: { not: "created" } }),
      ...(q.from || q.to
        ? {
            createdAt: {
              ...(q.from ? { gte: new Date(q.from) } : {}),
              ...(q.to ? { lte: new Date(q.to) } : {}),
            },
          }
        : {}),
      ...(term
        ? {
            OR: [
              { receiptNo: { equals: term.toUpperCase() } },
              { gatewayOrderId: term },
              { user: { email: { contains: term, mode: "insensitive" } } },
              { user: { publicId: term.toUpperCase() } },
              { payments: { some: { gatewayPaymentId: term } } },
            ],
          }
        : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        include: {
          plan: { select: { name: true } },
          user: { select: { email: true, publicId: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    return { total, items };
  }

  async order(id: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        plan: true,
        user: {
          select: {
            id: true,
            email: true,
            publicId: true,
            profile: { select: { fullName: true } },
          },
        },
        payments: { orderBy: { createdAt: "asc" } },
        refunds: { orderBy: { createdAt: "asc" } },
        subscriptions: true,
      },
    });
    if (!order) throw new NotFoundException({ code: "NOT_FOUND", message: "Order not found" });
    return order;
  }

  async subscriptions(q: { q?: string; page: number; pageSize: number }) {
    const term = q.q?.trim();
    const where: Prisma.SubscriptionWhereInput = term
      ? {
          user: {
            OR: [
              { email: { contains: term, mode: "insensitive" } },
              { publicId: term.toUpperCase() },
            ],
          },
        }
      : {};
    const [total, items] = await Promise.all([
      this.prisma.subscription.count({ where }),
      this.prisma.subscription.findMany({
        where,
        include: {
          plan: { select: { name: true } },
          exam: { select: { name: true } },
          user: { select: { email: true, publicId: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    const now = Date.now();
    return {
      total,
      items: items.map((s) => ({
        ...s,
        active: s.status === "active" && s.startsAt.getTime() <= now && s.endsAt.getTime() > now,
      })),
    };
  }

  /** Manual grant (support/goodwill/offline payment). Stacks on any active subscription with the same coverage. */
  async grant(
    adminId: string,
    input: { user: string; planId: string; durationDays?: number; note: string },
  ) {
    const user = await this.prisma.db.user.findFirst({
      where: {
        OR: [{ publicId: input.user.toUpperCase() }, { email: input.user.toLowerCase() }],
        userType: "user",
      },
    });
    if (!user)
      throw new BadRequestException({
        code: "USER_NOT_FOUND",
        message: "No student with that ID or email",
      });
    const plan = await this.prisma.plan.findUnique({ where: { id: input.planId } });
    if (!plan) throw new BadRequestException({ code: "PLAN_NOT_FOUND", message: "Plan not found" });
    const now = new Date();
    const current = await this.prisma.subscription.findFirst({
      where: { userId: user.id, examId: plan.examId, status: "active", endsAt: { gt: now } },
      orderBy: { endsAt: "desc" },
    });
    return this.prisma.subscription.create({
      data: {
        userId: user.id,
        planId: plan.id,
        examId: plan.examId,
        ...subscriptionWindow(
          now,
          current?.endsAt ?? null,
          input.durationDays ?? plan.durationDays,
        ),
        source: "manual",
        grantedById: adminId,
        note: input.note,
      },
    });
  }

  async extend(id: string, days: number, note: string) {
    const sub = await this.prisma.subscription.findUnique({ where: { id } });
    if (!sub) throw new NotFoundException({ code: "NOT_FOUND", message: "Subscription not found" });
    if (sub.status !== "active")
      throw new ConflictException({
        code: "SUBSCRIPTION_REVOKED",
        message: "Revoked subscriptions can't be extended",
      });
    const base = sub.endsAt.getTime() > Date.now() ? sub.endsAt.getTime() : Date.now();
    const after = await this.prisma.subscription.update({
      where: { id },
      data: {
        endsAt: new Date(base + days * DAY),
        note: [sub.note, `+${days}d: ${note}`].filter(Boolean).join(" | "),
      },
    });
    return { before: { endsAt: sub.endsAt }, after: { endsAt: after.endsAt } };
  }

  async revoke(id: string, note: string) {
    const sub = await this.prisma.subscription.findUnique({ where: { id } });
    if (!sub) throw new NotFoundException({ code: "NOT_FOUND", message: "Subscription not found" });
    const now = new Date();
    await this.prisma.subscription.update({
      where: { id },
      data: {
        status: "revoked",
        endsAt: sub.endsAt < now ? sub.endsAt : now,
        note: [sub.note, `revoked: ${note}`].filter(Boolean).join(" | "),
      },
    });
    return { before: { status: sub.status, endsAt: sub.endsAt }, after: { status: "revoked" } };
  }

  async refunds(q: { page: number; pageSize: number }) {
    const [total, items] = await Promise.all([
      this.prisma.refund.count(),
      this.prisma.refund.findMany({
        include: {
          order: {
            select: {
              receiptNo: true,
              amountPaise: true,
              user: { select: { email: true, publicId: true } },
              plan: { select: { name: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    return { total, items };
  }

  /**
   * Revenue = paid orders minus processed refunds. Daily series via SQL
   * (date_trunc in IST) because Prisma can't group by a computed date.
   */
  async stats() {
    const since = new Date(Date.now() - 30 * DAY);
    const [paidAll, paid30, refundedAll, refunded30, activeSubs, byDay] = await Promise.all([
      this.prisma.order.aggregate({
        where: { status: { in: ["paid", "refunded"] } },
        _sum: { amountPaise: true },
        _count: true,
      }),
      this.prisma.order.aggregate({
        where: { status: { in: ["paid", "refunded"] }, paidAt: { gte: since } },
        _sum: { amountPaise: true },
        _count: true,
      }),
      this.prisma.refund.aggregate({ where: { status: "processed" }, _sum: { amountPaise: true } }),
      this.prisma.refund.aggregate({
        where: { status: "processed", processedAt: { gte: since } },
        _sum: { amountPaise: true },
      }),
      this.prisma.subscription.count({
        where: { status: "active", startsAt: { lte: new Date() }, endsAt: { gt: new Date() } },
      }),
      this.prisma.$queryRaw<{ day: Date; paise: bigint; orders: bigint }[]>`
        SELECT date_trunc('day', paid_at AT TIME ZONE 'Asia/Kolkata') AS day,
               SUM(amount_paise)::bigint AS paise, COUNT(*)::bigint AS orders
        FROM orders
        WHERE status IN ('paid', 'refunded') AND paid_at >= ${since}
        GROUP BY 1 ORDER BY 1`,
    ]);
    return {
      revenuePaise: (paidAll._sum.amountPaise ?? 0) - (refundedAll._sum.amountPaise ?? 0),
      revenue30dPaise: (paid30._sum.amountPaise ?? 0) - (refunded30._sum.amountPaise ?? 0),
      paidOrders: paidAll._count,
      paidOrders30d: paid30._count,
      refundedPaise: refundedAll._sum.amountPaise ?? 0,
      activeSubscriptions: activeSubs,
      daily: byDay.map((d) => ({
        day: d.day.toISOString().slice(0, 10),
        paise: Number(d.paise),
        orders: Number(d.orders),
      })),
    };
  }
}

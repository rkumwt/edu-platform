import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { type CheckoutOrderDto, type OrderDto } from "@repo/types";
import { AppConfigService } from "../config/app-config.service.js";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { uniqueTarget } from "../prisma/prisma-errors.js";
import { MockGateway } from "./gateway/mock.gateway.js";
import {
  type GatewayEvent,
  type GatewayPayment,
  PAYMENT_GATEWAY,
  type PaymentGateway,
} from "./gateway/payment-gateway.js";
import { orderTotals, subscriptionWindow } from "./pricing.js";

export const ORDER_PAID = "order.paid";
export const ORDER_REFUNDED = "order.refunded";
export interface OrderEvent {
  orderId: string;
}

type Tx = Prisma.TransactionClient;
const notFound = () => new NotFoundException({ code: "NOT_FOUND", message: "Order not found" });

/**
 * The purchase lifecycle:
 *   createOrder (price from DB) → browser checkout → verify (signature +
 *   server-side fetch from the gateway) and/or webhook → fulfil
 * Both paths call the same idempotent `fulfil`, so a payment is never
 * applied twice and is still applied if the student closes the tab before
 * the verify call (the webhook delivers it).
 */
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventEmitter2,
    private readonly config: AppConfigService,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
  ) {}

  async createOrder(userId: string, planId: string): Promise<CheckoutOrderDto> {
    const user = await this.prisma.db.user.findUniqueOrThrow({
      where: { id: userId },
      include: { profile: true },
    });
    if (!user.emailVerifiedAt) {
      throw new ForbiddenException({
        code: "EMAIL_NOT_VERIFIED",
        message: "Verify your email before buying a plan",
      });
    }
    const plan = await this.prisma.plan.findFirst({ where: { id: planId, isActive: true } });
    if (!plan)
      throw new NotFoundException({ code: "PLAN_NOT_FOUND", message: "This plan isn't available" });

    // Phase 7 adds referral/affiliate discounts and points here.
    const totals = orderTotals({ basePaise: plan.pricePaise });
    const order = await this.prisma.order.create({
      data: { userId, planId, ...totals, gateway: this.gateway.name },
    });
    const { gatewayOrderId } = await this.gateway.createOrder({
      amountPaise: totals.amountPaise,
      currency: "INR",
      receipt: order.id,
      notes: { orderId: order.id, userId, planId },
    });
    await this.prisma.order.update({ where: { id: order.id }, data: { gatewayOrderId } });
    return {
      orderId: order.id,
      gateway: this.gateway.name,
      gatewayOrderId,
      keyId: this.gateway.publicKey,
      amountPaise: totals.amountPaise,
      currency: "INR",
      planName: plan.name,
      prefill: { email: user.email, name: user.profile?.fullName ?? "" },
    };
  }

  /**
   * Called by the browser right after checkout, for an instant result. The
   * signature proves the gateway issued this payment id for this order; the
   * server-side fetch confirms it was actually captured, for the right amount.
   */
  async verify(
    userId: string,
    orderId: string,
    paymentId: string,
    signature: string,
  ): Promise<{ status: "paid" | "processing" | "failed" }> {
    const order = await this.ownedOrder(userId, orderId);
    if (order.status === "paid") return { status: "paid" };
    if (
      !order.gatewayOrderId ||
      !this.gateway.verifyPaymentSignature({
        gatewayOrderId: order.gatewayOrderId,
        paymentId,
        signature,
      })
    ) {
      throw new BadRequestException({
        code: "INVALID_SIGNATURE",
        message: "Payment verification failed",
      });
    }
    const payment = await this.gateway.fetchPayment(paymentId);
    if (payment.status === "captured") {
      await this.fulfil(payment);
      const fresh = await this.prisma.order.findUniqueOrThrow({
        where: { id: orderId },
        select: { status: true },
      });
      return { status: fresh.status === "paid" ? "paid" : "processing" };
    }
    if (payment.status === "failed") {
      await this.markFailed(payment);
      return { status: "failed" };
    }
    // authorized but not yet captured: the webhook will finish it.
    return { status: "processing" };
  }

  /**
   * Idempotent: locks the order row, applies the payment once, creates or
   * extends the subscription, assigns the receipt number. Re-running for an
   * already-paid order is a no-op.
   */
  async fulfil(payment: GatewayPayment): Promise<void> {
    const paidOrderId = await this.prisma.$transaction(async (tx) => {
      const order = await this.lockOrder(tx, payment.gatewayOrderId);
      if (!order) {
        this.logger.warn({ gatewayOrderId: payment.gatewayOrderId }, "Payment for unknown order");
        return null;
      }
      await this.upsertPayment(tx, order.id, payment);
      if (order.status === "paid" || order.status === "refunded") return null;
      if (payment.amountPaise !== order.amount_paise) {
        // Never grant access for a payment that doesn't match the price.
        this.logger.error(
          { orderId: order.id, expected: order.amount_paise, got: payment.amountPaise },
          "Payment amount mismatch",
        );
        return null;
      }
      const [next] = await tx.$queryRaw<
        { seq: bigint }[]
      >`SELECT nextval('order_receipt_seq') AS seq`;
      const seq = next!.seq;
      const now = new Date();
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: "paid",
          paidAt: now,
          failedAt: null,
          receiptNo: `RCPT-${String(seq).padStart(6, "0")}`,
        },
      });
      const plan = await tx.plan.findUniqueOrThrow({ where: { id: order.plan_id } });
      const current = await tx.subscription.findFirst({
        where: {
          userId: order.user_id,
          examId: plan.examId,
          status: "active",
          endsAt: { gt: now },
        },
        orderBy: { endsAt: "desc" },
      });
      await tx.subscription.create({
        data: {
          userId: order.user_id,
          planId: plan.id,
          orderId: order.id,
          examId: plan.examId,
          ...subscriptionWindow(now, current?.endsAt ?? null, plan.durationDays),
          source: "purchase",
        },
      });
      return order.id;
    });
    if (paidOrderId) {
      this.logger.log({ orderId: paidOrderId }, "Order paid");
      this.events.emit(ORDER_PAID, { orderId: paidOrderId } satisfies OrderEvent);
    }
  }

  async markFailed(payment: GatewayPayment): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const order = await this.lockOrder(tx, payment.gatewayOrderId);
      if (!order) return;
      await this.upsertPayment(tx, order.id, payment);
      // A later successful attempt on the same order still wins (fulfil allows failed → paid).
      if (order.status === "created")
        await tx.order.update({
          where: { id: order.id },
          data: { status: "failed", failedAt: new Date() },
        });
    });
  }

  /**
   * Webhooks: signature over the raw body, then one row per event id —
   * a retried delivery of an already-processed event is acknowledged and
   * skipped. Processing errors return 500 so the gateway retries.
   */
  async handleWebhook(
    rawBody: Buffer | undefined,
    signature: string | undefined,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<{ ok: true; duplicate?: true }> {
    if (!rawBody || !this.gateway.verifyWebhook(rawBody, signature)) {
      throw new BadRequestException({
        code: "INVALID_SIGNATURE",
        message: "Invalid webhook signature",
      });
    }
    const payload = JSON.parse(rawBody.toString("utf8")) as unknown;
    const event = this.gateway.parseWebhook(payload, headers);
    if (!event.id)
      throw new BadRequestException({
        code: "MISSING_EVENT_ID",
        message: "Webhook has no event id",
      });

    let row;
    try {
      row = await this.prisma.paymentEvent.create({
        data: {
          gateway: this.gateway.name,
          gatewayEventId: event.id,
          type: event.type === "ignored" ? event.originalType : event.type,
          payload: payload as Prisma.InputJsonValue,
        },
      });
    } catch (err) {
      if (!uniqueTarget(err)) throw err;
      row = await this.prisma.paymentEvent.findUniqueOrThrow({
        where: { gatewayEventId: event.id },
      });
      if (row.processedAt) return { ok: true, duplicate: true };
    }

    try {
      await this.apply(event);
      await this.prisma.paymentEvent.update({
        where: { id: row.id },
        data: { processedAt: new Date(), error: null },
      });
      return { ok: true };
    } catch (err) {
      await this.prisma.paymentEvent.update({
        where: { id: row.id },
        data: { error: String((err as Error).message).slice(0, 500) },
      });
      throw err;
    }
  }

  /**
   * Full refund of a paid order. Access ends when the gateway confirms the
   * refund (refund.processed), or immediately if it's processed synchronously.
   */
  async refund(orderId: string, reason: string, adminId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { payments: true, refunds: true },
    });
    if (!order) throw notFound();
    if (order.status !== "paid")
      throw new ConflictException({
        code: "NOT_REFUNDABLE",
        message: "Only paid orders can be refunded",
      });
    if (order.refunds.some((r) => r.status !== "failed"))
      throw new ConflictException({
        code: "REFUND_EXISTS",
        message: "A refund is already in progress",
      });
    const payment = order.payments.find((p) => p.status === "captured");
    if (!payment)
      throw new ConflictException({
        code: "NO_CAPTURED_PAYMENT",
        message: "No captured payment on this order",
      });

    const result = await this.gateway.refund({
      paymentId: payment.gatewayPaymentId,
      amountPaise: order.amountPaise,
      notes: { orderId, reason },
    });
    const refund = await this.prisma.refund.create({
      data: {
        orderId,
        amountPaise: order.amountPaise,
        gatewayRefundId: result.gatewayRefundId,
        status: "pending",
        reason,
        createdById: adminId,
      },
    });
    if (result.status === "processed") await this.completeRefund(result.gatewayRefundId);
    else
      this.simulateMockWebhook({
        event: "refund.processed",
        refund: { id: result.gatewayRefundId, paymentId: payment.gatewayPaymentId },
      });
    return this.prisma.refund.findUniqueOrThrow({ where: { id: refund.id } });
  }

  async completeRefund(gatewayRefundId: string): Promise<void> {
    const refundedOrderId = await this.prisma.$transaction(async (tx) => {
      const refund = await tx.refund.findUnique({ where: { gatewayRefundId } });
      if (!refund || refund.status === "processed") return null;
      const now = new Date();
      await tx.refund.update({
        where: { id: refund.id },
        data: { status: "processed", processedAt: now },
      });
      await tx.order.update({
        where: { id: refund.orderId },
        data: { status: "refunded", refundedAt: now },
      });
      await tx.payment.updateMany({
        where: { orderId: refund.orderId, status: "captured" },
        data: { status: "refunded" },
      });
      // Access bought with this order ends now. Later stacked subscriptions are pulled back by the same length.
      const subs = await tx.subscription.findMany({
        where: { orderId: refund.orderId, status: "active" },
      });
      for (const s of subs) {
        await tx.subscription.update({
          where: { id: s.id },
          data: {
            status: "revoked",
            endsAt: s.startsAt < now ? now : s.startsAt,
            note: "Refunded",
          },
        });
      }
      return refund.orderId;
    });
    if (refundedOrderId)
      this.events.emit(ORDER_REFUNDED, { orderId: refundedOrderId } satisfies OrderEvent);
  }

  async failRefund(gatewayRefundId: string): Promise<void> {
    await this.prisma.refund.updateMany({
      where: { gatewayRefundId, status: "pending" },
      data: { status: "failed" },
    });
  }

  // ---- student reads ----------------------------------------------------

  async myOrders(userId: string): Promise<OrderDto[]> {
    const orders = await this.prisma.order.findMany({
      where: { userId, status: { not: "created" } },
      include: { plan: true },
      orderBy: { createdAt: "desc" },
    });
    return orders.map(toOrderDto);
  }

  async myOrder(userId: string, orderId: string): Promise<OrderDto> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, userId },
      include: { plan: true },
    });
    if (!order) throw notFound();
    return toOrderDto(order);
  }

  // ---- dev-only mock checkout ------------------------------------------

  /**
   * Simulates paying in the gateway's checkout: returns the handler response
   * (payment id + signature) and, like a real gateway, also sends the webhook.
   */
  async mockCheckout(userId: string, orderId: string, outcome: "captured" | "failed") {
    if (!(this.gateway instanceof MockGateway) || this.config.isProduction)
      throw new NotFoundException();
    const order = await this.ownedOrder(userId, orderId);
    const paid = this.gateway.pay(order.gatewayOrderId!, order.amountPaise, outcome);
    this.simulateMockWebhook({
      event: outcome === "captured" ? "payment.captured" : "payment.failed",
      payment: { id: paid.paymentId },
    });
    return paid;
  }

  private simulateMockWebhook(event: Record<string, unknown>): void {
    if (!(this.gateway instanceof MockGateway)) return;
    const hook = this.gateway.webhook(event);
    // Small delay, like a real gateway, so the verify path and webhook race realistically.
    setTimeout(() => {
      this.handleWebhook(hook.raw, hook.signature, { "x-mock-event-id": hook.eventId }).catch(
        (err: unknown) => this.logger.error({ err }, "Mock webhook failed"),
      );
    }, 50).unref();
  }

  // ---- internals ----------------------------------------------------------

  private async apply(event: GatewayEvent): Promise<void> {
    switch (event.type) {
      case "payment.captured":
        return this.fulfil(event.payment);
      case "payment.failed":
        return this.markFailed(event.payment);
      case "refund.processed":
        return this.completeRefund(event.refundId);
      case "refund.failed":
        return this.failRefund(event.refundId);
      case "ignored":
        return;
    }
  }

  private async lockOrder(tx: Tx, gatewayOrderId: string) {
    const rows = await tx.$queryRaw<
      { id: string; status: string; amount_paise: number; user_id: string; plan_id: string }[]
    >`
      SELECT id, status, amount_paise, user_id, plan_id FROM orders WHERE gateway_order_id = ${gatewayOrderId} FOR UPDATE`;
    return rows[0] ?? null;
  }

  private async upsertPayment(tx: Tx, orderId: string, p: GatewayPayment): Promise<void> {
    const data = {
      status: p.status,
      amountPaise: p.amountPaise,
      method: p.method,
      rawResponse: (p.raw ?? null) as Prisma.InputJsonValue,
    };
    await tx.payment.upsert({
      where: { gatewayPaymentId: p.id },
      create: { orderId, gatewayPaymentId: p.id, ...data },
      // Don't move a payment backwards (e.g. a late "authorized" after "captured").
      update:
        p.status === "captured" || p.status === "failed" ? data : { rawResponse: data.rawResponse },
    });
  }

  private async ownedOrder(userId: string, orderId: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order || order.userId !== userId) throw notFound();
    return order;
  }
}

export function toOrderDto(o: Prisma.OrderGetPayload<{ include: { plan: true } }>): OrderDto {
  return {
    id: o.id,
    status: o.status,
    receiptNo: o.receiptNo,
    plan: {
      id: o.plan.id,
      name: o.plan.name,
      nameHi: o.plan.nameHi,
      durationDays: o.plan.durationDays,
    },
    basePaise: o.basePaise,
    discountPaise: o.discountPaise,
    pointsDiscountPaise: o.pointsDiscountPaise,
    taxPaise: o.taxPaise,
    amountPaise: o.amountPaise,
    currency: o.currency,
    createdAt: o.createdAt.toISOString(),
    paidAt: o.paidAt?.toISOString() ?? null,
    refundedAt: o.refundedAt?.toISOString() ?? null,
  };
}

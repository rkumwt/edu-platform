import { randomBytes } from "node:crypto";
import { type GatewayEvent, type GatewayPayment, type PaymentGateway } from "./payment-gateway.js";
import { checkoutSignature, hmacHex, safeEqualHex } from "./signatures.js";

/**
 * Stand-in for Razorpay in development and tests (refused in production by
 * env validation). Same signature scheme and webhook shapes, so the real
 * verification/fulfilment code runs. Payment ids encode what a real gateway
 * would look up: mock_pay_<orderId>_<amount>_<status>_<rand>.
 */
export class MockGateway implements PaymentGateway {
  readonly name = "mock" as const;
  readonly publicKey = null;

  constructor(private readonly secret: string) {}

  async createOrder(): Promise<{ gatewayOrderId: string }> {
    return { gatewayOrderId: `mock_order_${randomBytes(8).toString("hex")}` };
  }

  verifyPaymentSignature(input: {
    gatewayOrderId: string;
    paymentId: string;
    signature: string;
  }): boolean {
    return safeEqualHex(
      checkoutSignature(this.secret, input.gatewayOrderId, input.paymentId),
      input.signature,
    );
  }

  verifyWebhook(rawBody: Buffer, signature: string | undefined): boolean {
    return !!signature && safeEqualHex(hmacHex(this.secret, rawBody), signature);
  }

  parseWebhook(
    payload: unknown,
    headers: Record<string, string | string[] | undefined>,
  ): GatewayEvent {
    const body = payload as {
      event: string;
      payment?: { id: string };
      refund?: { id: string; paymentId: string };
    };
    const id = String(headers["x-mock-event-id"] ?? "");
    if ((body.event === "payment.captured" || body.event === "payment.failed") && body.payment) {
      return { id, type: body.event, payment: this.decode(body.payment.id) };
    }
    if ((body.event === "refund.processed" || body.event === "refund.failed") && body.refund) {
      return { id, type: body.event, refundId: body.refund.id, paymentId: body.refund.paymentId };
    }
    return { id, type: "ignored", originalType: body.event };
  }

  async fetchPayment(paymentId: string): Promise<GatewayPayment> {
    return this.decode(paymentId);
  }

  async refund(): Promise<{ gatewayRefundId: string; status: "pending" | "processed" }> {
    return { gatewayRefundId: `mock_rfnd_${randomBytes(8).toString("hex")}`, status: "pending" };
  }

  // ---- helpers used by the dev-only mock checkout endpoint -------------

  /** What "paying" in the mock checkout returns (like Razorpay's handler response). */
  pay(gatewayOrderId: string, amountPaise: number, outcome: "captured" | "failed") {
    const paymentId = `mock_pay_${gatewayOrderId}_${amountPaise}_${outcome}_${randomBytes(4).toString("hex")}`;
    return { paymentId, signature: checkoutSignature(this.secret, gatewayOrderId, paymentId) };
  }

  /** A signed webhook request, as the gateway would send it. */
  webhook(event: Record<string, unknown>) {
    const raw = Buffer.from(JSON.stringify(event));
    return {
      raw,
      signature: hmacHex(this.secret, raw),
      eventId: `mock_evt_${randomBytes(8).toString("hex")}`,
    };
  }

  private decode(paymentId: string): GatewayPayment {
    const m = /^mock_pay_(mock_order_[0-9a-f]+)_(\d+)_(captured|failed)_[0-9a-f]+$/.exec(paymentId);
    if (!m) throw new Error("Unknown mock payment");
    return {
      id: paymentId,
      gatewayOrderId: m[1]!,
      amountPaise: Number(m[2]),
      status: m[3] as "captured" | "failed",
      method: "mock",
      raw: { id: paymentId },
    };
  }
}

import { Logger, ServiceUnavailableException } from "@nestjs/common";
import { type GatewayEvent, type GatewayPayment, type PaymentGateway } from "./payment-gateway.js";
import { checkoutSignature, hmacHex, safeEqualHex } from "./signatures.js";

const API = "https://api.razorpay.com/v1";

interface RzpPayment {
  id: string;
  order_id: string;
  status: GatewayPayment["status"];
  amount: number;
  method?: string;
}

/**
 * Razorpay over its REST API (no SDK: four endpoints, easier to audit).
 * Works identically with test keys (rzp_test_…) and live keys.
 */
export class RazorpayGateway implements PaymentGateway {
  readonly name = "razorpay" as const;
  private readonly logger = new Logger(RazorpayGateway.name);

  constructor(
    private readonly keyId: string,
    private readonly keySecret: string,
    private readonly webhookSecret: string,
    private readonly http: typeof fetch = fetch,
  ) {}

  get publicKey(): string {
    return this.keyId;
  }

  async createOrder(input: {
    amountPaise: number;
    currency: "INR";
    receipt: string;
    notes: Record<string, string>;
  }) {
    const order = await this.call<{ id: string }>("POST", "/orders", {
      amount: input.amountPaise,
      currency: input.currency,
      receipt: input.receipt.slice(0, 40),
      notes: input.notes,
    });
    return { gatewayOrderId: order.id };
  }

  verifyPaymentSignature(input: {
    gatewayOrderId: string;
    paymentId: string;
    signature: string;
  }): boolean {
    return safeEqualHex(
      checkoutSignature(this.keySecret, input.gatewayOrderId, input.paymentId),
      input.signature,
    );
  }

  verifyWebhook(rawBody: Buffer, signature: string | undefined): boolean {
    return !!signature && safeEqualHex(hmacHex(this.webhookSecret, rawBody), signature);
  }

  parseWebhook(
    payload: unknown,
    headers: Record<string, string | string[] | undefined>,
  ): GatewayEvent {
    const body = payload as {
      event: string;
      payload?: {
        payment?: { entity: RzpPayment };
        refund?: { entity: { id: string; payment_id: string } };
      };
    };
    // Razorpay sends a unique id per event in this header (stable across retries).
    const id = String(headers["x-razorpay-event-id"] ?? "");
    if (
      (body.event === "payment.captured" || body.event === "payment.failed") &&
      body.payload?.payment
    ) {
      return { id, type: body.event, payment: toPayment(body.payload.payment.entity) };
    }
    if (
      (body.event === "refund.processed" || body.event === "refund.failed") &&
      body.payload?.refund
    ) {
      const r = body.payload.refund.entity;
      return { id, type: body.event, refundId: r.id, paymentId: r.payment_id };
    }
    return { id, type: "ignored", originalType: body.event };
  }

  async fetchPayment(paymentId: string): Promise<GatewayPayment> {
    return toPayment(
      await this.call<RzpPayment>("GET", `/payments/${encodeURIComponent(paymentId)}`),
    );
  }

  async refund(input: { paymentId: string; amountPaise: number; notes: Record<string, string> }) {
    const r = await this.call<{ id: string; status: string }>(
      "POST",
      `/payments/${encodeURIComponent(input.paymentId)}/refund`,
      {
        amount: input.amountPaise,
        notes: input.notes,
      },
    );
    return {
      gatewayRefundId: r.id,
      status: r.status === "processed" ? ("processed" as const) : ("pending" as const),
    };
  }

  private async call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await this.http(`${API}${path}`, {
        method,
        headers: {
          authorization: `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64")}`,
          ...(body ? { "content-type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(15_000),
      });
    } catch (err) {
      this.logger.error({ err, path }, "Razorpay unreachable");
      throw new ServiceUnavailableException({
        code: "GATEWAY_UNAVAILABLE",
        message: "Payment service is unavailable. Please try again.",
      });
    }
    const json = (await res.json().catch(() => ({}))) as T & { error?: { description?: string } };
    if (!res.ok) {
      this.logger.error({ status: res.status, path, error: json.error }, "Razorpay API error");
      throw new ServiceUnavailableException({
        code: "GATEWAY_ERROR",
        message: json.error?.description ?? "Payment service error",
      });
    }
    return json;
  }
}

function toPayment(p: RzpPayment): GatewayPayment {
  return {
    id: p.id,
    gatewayOrderId: p.order_id,
    status: p.status,
    amountPaise: p.amount,
    method: p.method ?? null,
    raw: p,
  };
}

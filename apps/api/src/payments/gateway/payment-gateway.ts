/**
 * What the app needs from a payment provider. Razorpay is the first
 * implementation; another provider (Cashfree, PhonePe, Stripe…) is a new
 * class + a PAYMENT_GATEWAY value, with no changes to orders/subscriptions.
 */
export interface PaymentGateway {
  readonly name: "razorpay" | "mock";
  /** Public key for the browser checkout (null if not applicable). */
  readonly publicKey: string | null;

  createOrder(input: {
    amountPaise: number;
    currency: "INR";
    receipt: string;
    notes: Record<string, string>;
  }): Promise<{ gatewayOrderId: string }>;

  /** Checks the signature the browser receives after paying (proves the gateway produced it). */
  verifyPaymentSignature(input: {
    gatewayOrderId: string;
    paymentId: string;
    signature: string;
  }): boolean;

  /** Checks a webhook's signature over the exact raw request body. */
  verifyWebhook(rawBody: Buffer, signature: string | undefined): boolean;

  /** Normalises a verified webhook payload into the events we act on. */
  parseWebhook(
    payload: unknown,
    headers: Record<string, string | string[] | undefined>,
  ): GatewayEvent;

  /** Server-to-server lookup: the authoritative status of a payment. */
  fetchPayment(paymentId: string): Promise<GatewayPayment>;

  refund(input: {
    paymentId: string;
    amountPaise: number;
    notes: Record<string, string>;
  }): Promise<{ gatewayRefundId: string; status: "pending" | "processed" }>;
}

export interface GatewayPayment {
  id: string;
  gatewayOrderId: string;
  status: "created" | "authorized" | "captured" | "failed" | "refunded";
  amountPaise: number;
  method: string | null;
  raw: unknown;
}

export type GatewayEvent =
  | { id: string; type: "payment.captured" | "payment.failed"; payment: GatewayPayment }
  | { id: string; type: "refund.processed" | "refund.failed"; refundId: string; paymentId: string }
  | { id: string; type: "ignored"; originalType: string };

export const PAYMENT_GATEWAY = Symbol("PAYMENT_GATEWAY");

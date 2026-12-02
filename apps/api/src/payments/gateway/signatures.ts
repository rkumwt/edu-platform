import { createHmac, timingSafeEqual } from "node:crypto";

export function hmacHex(secret: string, data: string | Buffer): string {
  return createHmac("sha256", secret).update(data).digest("hex");
}

/** Constant-time compare of two hex strings (no early exit on the first mismatch). */
export function safeEqualHex(a: string, b: string): boolean {
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Razorpay Checkout signature: HMAC-SHA256(order_id + "|" + payment_id, key_secret). */
export function checkoutSignature(
  secret: string,
  gatewayOrderId: string,
  paymentId: string,
): string {
  return hmacHex(secret, `${gatewayOrderId}|${paymentId}`);
}

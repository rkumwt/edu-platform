import { z } from "zod";

/** All money is integer paise (₹1 = 100 paise). Never floats. */
export const paiseSchema = z.coerce.number().int().min(0).max(100_000_000);

export const planInputSchema = z.object({
  /** null = all exams */
  examId: z.uuid().nullable().default(null),
  name: z.string().trim().min(2).max(120),
  nameHi: z.string().trim().min(1).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(80),
  description: z.string().trim().max(2000).nullable().default(null),
  /** Bullet points shown on the pricing page. */
  features: z.array(z.string().trim().min(1).max(160)).max(12).default([]),
  pricePaise: paiseSchema.refine((v) => v >= 100, { message: "Minimum price is ₹1" }),
  durationDays: z.coerce.number().int().min(1).max(3660),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(0),
});
export const planUpdateSchema = planInputSchema.omit({ examId: true }).partial();

export const createOrderSchema = z.object({
  planId: z.uuid(),
  /** Spend points on this order (capped by max_redeem_percent). */
  usePoints: z.boolean().default(false),
});
export const checkoutQuoteQuerySchema = z.object({
  planId: z.uuid(),
  usePoints: z
    .enum(["true", "false", "1", "0"])
    .default("false")
    .transform((v) => v === "true" || v === "1"),
});
export const verifyPaymentSchema = z.object({
  paymentId: z.string().min(4).max(100),
  signature: z.string().min(10).max(200),
});

export const ORDER_STATUSES = ["created", "paid", "failed", "refunded"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ordersQuerySchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  q: z.string().trim().max(100).optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const grantSubscriptionSchema = z.object({
  /** Student public id (RPX-…) or email */
  user: z.string().trim().min(3).max(254),
  planId: z.uuid(),
  durationDays: z.coerce.number().int().min(1).max(3660).optional(),
  note: z.string().trim().min(3).max(500),
});
export const extendSubscriptionSchema = z.object({
  days: z.coerce.number().int().min(1).max(3660),
  note: z.string().trim().min(3).max(500),
});
export const createRefundSchema = z.object({
  orderId: z.uuid(),
  reason: z.string().trim().min(3).max(500),
});

export interface PlanDto {
  id: string;
  slug: string;
  name: string;
  nameHi: string;
  description: string | null;
  features: string[];
  pricePaise: number;
  durationDays: number;
  exam: { id: string; slug: string; name: string; nameHi: string } | null;
}

/** What the browser needs to open the gateway's checkout. */
export interface CheckoutOrderDto {
  orderId: string;
  gateway: "razorpay" | "mock";
  gatewayOrderId: string;
  /** Public key for Razorpay Checkout (null for the mock gateway). */
  keyId: string | null;
  amountPaise: number;
  currency: "INR";
  planName: string;
  prefill: { email: string; name: string };
}

/** Price breakdown shown before paying; createOrder charges exactly this. */
export interface CheckoutQuoteDto {
  planId: string;
  basePaise: number;
  discountPaise: number;
  /** Why there's a discount: the code and its source, or null. */
  discount: { code: string; kind: "referral" | "affiliate"; percent: number } | null;
  pointsBalance: number;
  /** Most points this order can take (cap and balance applied). */
  pointsUsable: number;
  pointsUsed: number;
  pointsDiscountPaise: number;
  pointValuePaise: number;
  amountPaise: number;
}

export interface OrderDto {
  id: string;
  status: OrderStatus;
  receiptNo: string | null;
  plan: { id: string; name: string; nameHi: string; durationDays: number };
  basePaise: number;
  discountPaise: number;
  pointsUsed: number;
  pointsDiscountPaise: number;
  taxPaise: number;
  amountPaise: number;
  currency: string;
  createdAt: string;
  paidAt: string | null;
  refundedAt: string | null;
}

export interface SubscriptionDto {
  id: string;
  plan: { id: string; name: string; nameHi: string };
  exam: { slug: string; name: string; nameHi: string } | null;
  startsAt: string;
  endsAt: string;
  active: boolean;
  source: "purchase" | "manual";
}

/** "₹1,234.50" — formatting only; amounts stay in paise everywhere else. */
export function formatInr(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 ? 2 : 0,
  }).format(paise / 100);
}

import { z } from "zod";
import { referralCodeSchema } from "./auth.js";

/**
 * Referral & points settings. Stored in the `settings` table (key → JSON);
 * a missing row means the default below.
 */
export const rewardSettingsSchema = z.object({
  /** Value of one point in paise (100 = ₹1). */
  point_value_paise: z.coerce.number().int().min(1).max(10_000),
  /** Max share of an order (after discounts) payable with points. */
  max_redeem_percent: z.coerce.number().int().min(0).max(90),
  /** Points expire this many days after they're earned. */
  points_expiry_days: z.coerce.number().int().min(1).max(3650),
  /** Points the referrer earns when a referee's first order is paid. */
  referral_reward_points: z.coerce.number().int().min(0).max(100_000),
  /** First-purchase discount for someone who signed up with a referral code. */
  referee_discount_percent: z.coerce.number().int().min(0).max(90),
  /** Referral points are held this long after the paid order (refund window). */
  referral_hold_days: z.coerce.number().int().min(0).max(365),
});
export type RewardSettings = z.infer<typeof rewardSettingsSchema>;
export type RewardSettingKey = keyof RewardSettings;

export const REWARD_SETTING_DEFAULTS: RewardSettings = {
  point_value_paise: 100,
  max_redeem_percent: 20,
  points_expiry_days: 365,
  referral_reward_points: 50,
  referee_discount_percent: 10,
  referral_hold_days: 7,
};
export const rewardSettingsUpdateSchema = rewardSettingsSchema.partial();

export const REFERRAL_STATUSES = ["pending", "qualified", "rewarded", "rejected"] as const;
export type ReferralStatus = (typeof REFERRAL_STATUSES)[number];

export const POINT_TX_TYPES = ["earn", "redeem", "expire", "admin_adjust", "refund"] as const;
export type PointTxType = (typeof POINT_TX_TYPES)[number];
export const POINT_SOURCES = ["referral", "test", "streak", "admin", "profile", "order"] as const;
export type PointSource = (typeof POINT_SOURCES)[number];

export const affiliateInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: referralCodeSchema,
  refereeDiscountPercent: z.coerce.number().int().min(0).max(90),
  isActive: z.boolean().default(true),
  note: z.string().trim().max(500).nullable().default(null),
});
export const affiliateUpdateSchema = affiliateInputSchema.omit({ code: true }).partial();

export const pointsAdjustSchema = z.object({
  /** Student public id (RPX-…) or email */
  user: z.string().trim().min(3).max(254),
  points: z.coerce
    .number()
    .int()
    .min(-100_000)
    .max(100_000)
    .refine((v) => v !== 0, { message: "Points can't be 0" }),
  note: z.string().trim().min(3).max(500),
});

export const referralsQuerySchema = z.object({
  status: z.enum(REFERRAL_STATUSES).optional(),
  flagged: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "true")),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export const referralDecisionSchema = z.object({
  note: z.string().trim().min(3).max(500),
});

export const pointsHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export interface PointsSummaryDto {
  balance: number;
  /** Points expiring in the next 30 days, soonest first. */
  expiringSoon: { points: number; expiresAt: string }[];
  pointValuePaise: number;
  maxRedeemPercent: number;
}

export interface PointTransactionDto {
  id: string;
  points: number;
  type: PointTxType;
  source: PointSource;
  note: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface ReferralSummaryDto {
  code: string;
  /** Relative path; the web app prefixes its own origin. */
  path: string;
  rewardPoints: number;
  refereeDiscountPercent: number;
  holdDays: number;
  stats: { signedUp: number; qualified: number; rewarded: number; pointsEarned: number };
  recent: {
    name: string;
    status: ReferralStatus;
    joinedAt: string;
    rewardPoints: number | null;
  }[];
}

/** Public info for the /r/[code] landing page. */
export interface ReferralCodeInfoDto {
  code: string;
  kind: "referral" | "affiliate";
  /** Referrer's first name, or the affiliate's name. */
  name: string;
  discountPercent: number;
}

/** Points worth at most `percent` of `paise`, never more than `balance`. */
export function usablePoints(opts: {
  payablePaise: number;
  balance: number;
  pointValuePaise: number;
  maxRedeemPercent: number;
  /** The gateway's minimum charge; points never take the total below it. */
  minChargePaise?: number;
}): number {
  const minCharge = opts.minChargePaise ?? 100;
  const capPaise = Math.min(
    Math.floor((opts.payablePaise * opts.maxRedeemPercent) / 100),
    Math.max(0, opts.payablePaise - minCharge),
  );
  return Math.max(0, Math.min(opts.balance, Math.floor(capPaise / opts.pointValuePaise)));
}

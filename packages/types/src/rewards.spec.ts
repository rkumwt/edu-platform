import { describe, expect, it } from "vitest";
import {
  affiliateInputSchema,
  pointsAdjustSchema,
  REWARD_SETTING_DEFAULTS,
  rewardSettingsSchema,
  usablePoints,
} from "./rewards.js";

describe("usablePoints", () => {
  const base = { pointValuePaise: 100, maxRedeemPercent: 20 };

  it("caps by percent of the payable amount", () => {
    // 20% of ₹499 = ₹99.80 → 99 points at ₹1
    expect(usablePoints({ ...base, payablePaise: 49_900, balance: 1000 })).toBe(99);
  });

  it("never exceeds the balance", () => {
    expect(usablePoints({ ...base, payablePaise: 49_900, balance: 30 })).toBe(30);
  });

  it("keeps the gateway minimum charge", () => {
    expect(
      usablePoints({ pointValuePaise: 1, maxRedeemPercent: 90, payablePaise: 150, balance: 500 }),
    ).toBe(50);
    expect(usablePoints({ ...base, payablePaise: 100, balance: 10 })).toBe(0);
  });

  it("is zero when redemption is off or the balance is empty", () => {
    expect(usablePoints({ ...base, maxRedeemPercent: 0, payablePaise: 99_900, balance: 50 })).toBe(
      0,
    );
    expect(usablePoints({ ...base, payablePaise: 99_900, balance: 0 })).toBe(0);
  });
});

describe("reward schemas", () => {
  it("defaults are valid settings", () => {
    expect(rewardSettingsSchema.parse(REWARD_SETTING_DEFAULTS)).toEqual(REWARD_SETTING_DEFAULTS);
  });

  it("caps redemption and discounts at 90%", () => {
    expect(
      rewardSettingsSchema.safeParse({ ...REWARD_SETTING_DEFAULTS, max_redeem_percent: 100 })
        .success,
    ).toBe(false);
    expect(
      affiliateInputSchema.safeParse({
        name: "Tech Guru",
        code: "guru",
        refereeDiscountPercent: 95,
      }).success,
    ).toBe(false);
  });

  it("uppercases affiliate codes", () => {
    expect(
      affiliateInputSchema.parse({ name: "Tech Guru", code: "guru10", refereeDiscountPercent: 15 })
        .code,
    ).toBe("GURU10");
  });

  it("rejects a zero adjustment", () => {
    expect(pointsAdjustSchema.safeParse({ user: "RPX-1", points: 0, note: "oops" }).success).toBe(
      false,
    );
  });
});

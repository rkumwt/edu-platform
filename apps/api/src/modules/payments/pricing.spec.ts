import { orderTotals, subscriptionWindow } from "./pricing.js";

describe("orderTotals", () => {
  it("subtracts discounts and adds tax", () => {
    expect(
      orderTotals({
        basePaise: 49900,
        discountPaise: 5000,
        pointsDiscountPaise: 2000,
        taxPaise: 0,
      }),
    ).toEqual({
      basePaise: 49900,
      discountPaise: 5000,
      pointsDiscountPaise: 2000,
      taxPaise: 0,
      amountPaise: 42900,
    });
  });

  it("never goes below zero", () => {
    expect(
      orderTotals({ basePaise: 1000, discountPaise: 800, pointsDiscountPaise: 800 }).amountPaise,
    ).toBe(0);
  });
});

describe("subscriptionWindow", () => {
  const now = new Date("2026-12-01T00:00:00Z");

  it("starts now when nothing is active", () => {
    expect(subscriptionWindow(now, null, 30)).toEqual({
      startsAt: now,
      endsAt: new Date("2026-12-31T00:00:00Z"),
    });
    expect(subscriptionWindow(now, new Date("2026-11-01T00:00:00Z"), 30).startsAt).toEqual(now);
  });

  it("stacks onto an active subscription", () => {
    const end = new Date("2026-12-10T00:00:00Z");
    expect(subscriptionWindow(now, end, 30)).toEqual({
      startsAt: end,
      endsAt: new Date("2027-01-09T00:00:00Z"),
    });
  });
});

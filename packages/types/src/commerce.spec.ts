import { describe, expect, it } from "vitest";
import { formatInr, planInputSchema } from "./commerce.js";

describe("commerce", () => {
  it("formats paise as rupees", () => {
    expect(formatInr(49900)).toBe("₹499");
    expect(formatInr(12345)).toBe("₹123.45");
    expect(formatInr(10000000)).toBe("₹1,00,000");
  });

  it("requires integer paise prices of at least ₹1", () => {
    const base = {
      name: "Programmer 6 months",
      nameHi: "प्रोग्रामर 6 महीने",
      slug: "programmer-6m",
      durationDays: 180,
    };
    expect(planInputSchema.safeParse({ ...base, pricePaise: 49900 }).success).toBe(true);
    expect(planInputSchema.safeParse({ ...base, pricePaise: 99.5 }).success).toBe(false);
    expect(planInputSchema.safeParse({ ...base, pricePaise: 50 }).success).toBe(false);
  });
});

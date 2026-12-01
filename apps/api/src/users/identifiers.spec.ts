import { USERNAME_REGEX, referralCodeSchema } from "@repo/types";
import { generateReferralCode, generateUsername } from "./identifiers.js";

describe("identifiers", () => {
  it("builds referral codes from the name", () => {
    const code = generateReferralCode("Rajesh Kumawat", "r@x.com");
    expect(code).toMatch(/^RAJESH[2-9A-HJKMNP-Z]{2}$/);
    expect(referralCodeSchema.safeParse(code).success).toBe(true);
  });

  it("falls back to the email for non-Latin names, then to RPX", () => {
    expect(generateReferralCode("राजेश", "asha.k@x.com")).toMatch(/^ASHAK/);
    expect(generateReferralCode("राजेश", "12@x.com")).toMatch(/^RPX/);
  });

  it("lengthens the random part on retries", () => {
    expect(generateReferralCode("Asha", "a@x.com", 2)).toHaveLength(4 + 4);
  });

  it("builds valid usernames for any input", () => {
    for (const [name, email] of [
      ["Rajesh Kumawat", "r@x.com"],
      ["राजेश कुमावत", "rk.99@x.com"],
      ["!!", "12345@x.com"],
      ["A", "b@x.com"],
    ] as const) {
      const u = generateUsername(name, email);
      expect(u).toMatch(USERNAME_REGEX);
    }
    expect(generateUsername("Rajesh Kumawat", "r@x.com")).toMatch(/^rajesh\d{4}$/);
  });
});

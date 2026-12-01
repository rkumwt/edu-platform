import { describe, expect, it } from "vitest";
import { emailSchema, referralCodeSchema, registerSchema } from "./auth.js";
import { RAJASTHAN_DISTRICTS, districtSchema } from "./districts.js";
import { phoneSchema, updateProfileSchema, usernameSchema } from "./user.js";

describe("auth & user schemas", () => {
  it("normalises emails", () => {
    expect(emailSchema.parse("  Rajesh@Example.COM ")).toBe("rajesh@example.com");
    expect(emailSchema.safeParse("nope").success).toBe(false);
  });

  it("uppercases referral codes", () => {
    expect(referralCodeSchema.parse(" rajesh4k ")).toBe("RAJESH4K");
    expect(referralCodeSchema.safeParse("a!").success).toBe(false);
  });

  it("enforces the password length policy on register", () => {
    const base = { email: "a@b.co", fullName: "Asha" };
    expect(registerSchema.safeParse({ ...base, password: "short" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: "long enough" }).success).toBe(true);
  });

  it("validates and lowercases usernames", () => {
    expect(usernameSchema.parse("Rajesh_01")).toBe("rajesh_01");
    for (const bad of ["ab", "1abc", "has space", "a".repeat(31), "hé"]) {
      expect(usernameSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("normalises Indian mobile numbers", () => {
    expect(phoneSchema.parse("98290-12345")).toBe("+919829012345");
    expect(phoneSchema.parse("+91 9829012345")).toBe("+919829012345");
    expect(phoneSchema.safeParse("12345").success).toBe(false);
    expect(phoneSchema.safeParse("5829012345").success).toBe(false);
  });

  it("has 41 unique districts", () => {
    const slugs = RAJASTHAN_DISTRICTS.map((d) => d.slug);
    expect(new Set(slugs).size).toBe(41);
    expect(districtSchema.safeParse("jaipur").success).toBe(true);
    expect(districtSchema.safeParse("mumbai").success).toBe(false);
  });

  it("rejects empty profile updates", () => {
    expect(updateProfileSchema.safeParse({}).success).toBe(false);
    expect(updateProfileSchema.safeParse({ bio: null }).success).toBe(true);
  });
});

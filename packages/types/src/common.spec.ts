import { describe, expect, it } from "vitest";
import { healthResponseSchema, languageSchema } from "./common.js";

describe("shared schemas", () => {
  it("accepts supported languages only", () => {
    expect(languageSchema.safeParse("hi").success).toBe(true);
    expect(languageSchema.safeParse("fr").success).toBe(false);
  });

  it("validates a health payload", () => {
    const result = healthResponseSchema.safeParse({
      status: "ok",
      service: "api",
      uptimeSec: 1.5,
      timestamp: new Date().toISOString(),
    });
    expect(result.success).toBe(true);
  });
});

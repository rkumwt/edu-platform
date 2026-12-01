import { describe, expect, it } from "vitest";
import { paginationQuerySchema } from "./api.js";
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
      checks: { database: "up", redis: "up" },
    });
    expect(result.success).toBe(true);
  });

  it("parses pagination query strings with defaults and limits", () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
    expect(paginationQuerySchema.parse({ page: "3", pageSize: "50" })).toEqual({
      page: 3,
      pageSize: 50,
    });
    expect(paginationQuerySchema.safeParse({ pageSize: "101" }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ page: "0" }).success).toBe(false);
  });
});

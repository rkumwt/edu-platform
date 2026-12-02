import { describe, expect, it } from "vitest";
import {
  describeUserAgent,
  pushSubscriptionSchema,
  qrIdSchema,
  sendNotificationSchema,
} from "./notifications.js";

describe("sendNotificationSchema", () => {
  const base = { title: "New test", body: "A new mock test is live", audience: "all" as const };

  it("accepts a broadcast without a URL", () => {
    expect(sendNotificationSchema.parse({ ...base, url: "" }).url).toBeUndefined();
  });

  it("only allows same-site paths", () => {
    expect(sendNotificationSchema.safeParse({ ...base, url: "/en/pricing" }).success).toBe(true);
    expect(sendNotificationSchema.safeParse({ ...base, url: "https://evil.example" }).success).toBe(
      false,
    );
    expect(sendNotificationSchema.safeParse({ ...base, url: "//evil.example" }).success).toBe(
      false,
    );
  });

  it("needs an exam for exam audiences", () => {
    expect(sendNotificationSchema.safeParse({ ...base, audience: "exam" }).success).toBe(false);
    expect(
      sendNotificationSchema.safeParse({
        ...base,
        audience: "exam",
        examId: "0190a5c2-7b7e-7cc0-a7b0-1d2c3e4f5a6b",
      }).success,
    ).toBe(true);
  });
});

describe("pushSubscriptionSchema", () => {
  it("rejects non-http endpoints", () => {
    const keys = { p256dh: "a", auth: "b" };
    expect(
      pushSubscriptionSchema.safeParse({ endpoint: "https://push.example/x", keys }).success,
    ).toBe(true);
    expect(
      pushSubscriptionSchema.safeParse({ endpoint: "javascript:alert(1)", keys }).success,
    ).toBe(false);
  });
});

describe("qrIdSchema", () => {
  it("accepts 32-byte base64url ids only", () => {
    expect(qrIdSchema.safeParse("a".repeat(43)).success).toBe(true);
    expect(qrIdSchema.safeParse("a".repeat(42)).success).toBe(false);
    expect(qrIdSchema.safeParse(`${"a".repeat(42)}/`).success).toBe(false);
  });
});

describe("describeUserAgent", () => {
  it("names common browsers and systems", () => {
    expect(
      describeUserAgent(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36",
      ),
    ).toEqual({ browser: "Chrome", os: "Windows" });
    expect(
      describeUserAgent(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
      ),
    ).toEqual({ browser: "Safari", os: "macOS" });
    expect(describeUserAgent(null)).toEqual({ browser: "Unknown browser", os: "Unknown OS" });
  });
});

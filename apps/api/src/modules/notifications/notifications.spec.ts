import { describe, expect, it } from "vitest";
import { isAllowedPushEndpoint } from "./push-endpoint.js";
import { planExpiryMessage, pointsExpiryMessage, testOpeningMessage } from "./reminder-messages.js";

describe("isAllowedPushEndpoint", () => {
  it("allows only real push services over https in production", () => {
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com/fcm/send/abc", true)).toBe(true);
    expect(
      isAllowedPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x", true),
    ).toBe(true);
    expect(isAllowedPushEndpoint("https://web.push.apple.com/QF1", true)).toBe(true);
    expect(isAllowedPushEndpoint("http://fcm.googleapis.com/x", true)).toBe(false);
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com:8443/x", true)).toBe(false);
    expect(isAllowedPushEndpoint("https://evilfcm.googleapis.com.attacker.io/x", true)).toBe(false);
    expect(isAllowedPushEndpoint("https://169.254.169.254/latest", true)).toBe(false);
    expect(isAllowedPushEndpoint("https://user:pw@fcm.googleapis.com/x", true)).toBe(false);
    expect(isAllowedPushEndpoint("not a url", true)).toBe(false);
  });

  it("allows local http endpoints outside production", () => {
    expect(isAllowedPushEndpoint("http://127.0.0.1:9999/push", false)).toBe(true);
    expect(isAllowedPushEndpoint("file:///etc/passwd", false)).toBe(false);
  });
});

describe("reminder messages", () => {
  const at = new Date("2026-12-05T04:30:00Z"); // 10:00 IST

  it("links test reminders to the test in the user's language", () => {
    const en = testOpeningMessage("en", { id: "t1", title: "Mock 3", availableFrom: at });
    expect(en.url).toBe("/en/tests/t1");
    expect(en.body).toContain("Mock 3");
    expect(en.body).toMatch(/10:00/);
    const hi = testOpeningMessage("hi", { id: "t1", title: "Mock 3", availableFrom: at });
    expect(hi.url).toBe("/hi/tests/t1");
    expect(hi.title).toMatch(/मॉक टेस्ट/);
  });

  it("names the plan and the points total", () => {
    expect(
      planExpiryMessage("en", { subscriptionId: "s1", planName: "Programmer 3M", endsAt: at }).body,
    ).toContain("Programmer 3M");
    expect(pointsExpiryMessage("en", { total: 120, soonest: at }).body).toContain("120 points");
  });
});

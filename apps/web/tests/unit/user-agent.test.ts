import { describe, expect, it } from "vitest";
import { describeUserAgent } from "@/components/settings/sessions-section";

describe("describeUserAgent", () => {
  it("labels common browsers and devices", () => {
    expect(
      describeUserAgent(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36",
      ),
    ).toEqual({ label: "Chrome · macOS", mobile: false });
    expect(
      describeUserAgent(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36",
      ),
    ).toEqual({ label: "Chrome · Android", mobile: true });
    expect(describeUserAgent(null)).toEqual({ label: null, mobile: false });
    expect(describeUserAgent("curl/8.7.1").label).toBe("curl/8.7.1");
  });
});

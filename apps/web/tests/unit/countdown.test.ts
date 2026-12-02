import { describe, expect, it } from "vitest";
import { formatClock } from "@/components/tests/use-countdown";

describe("formatClock", () => {
  it("formats minutes and hours", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(59)).toBe("00:59");
    expect(formatClock(600)).toBe("10:00");
    expect(formatClock(3661)).toBe("1:01:01");
  });
});

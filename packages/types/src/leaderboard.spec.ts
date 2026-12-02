import { describe, expect, it } from "vitest";
import { leaderboardQuerySchema, periodStart } from "./leaderboard.js";

describe("periodStart (IST)", () => {
  it("weeks start Monday 00:00 IST", () => {
    // Thu 3 Dec 2026, 10:00 IST → Mon 30 Nov 00:00 IST = 29 Nov 18:30 UTC
    const now = new Date("2026-12-03T04:30:00Z");
    expect(periodStart("weekly", now).toISOString()).toBe("2026-11-29T18:30:00.000Z");
  });

  it("uses the IST date near midnight", () => {
    // Sun 6 Dec 23:50 IST is still the week of 30 Nov; Mon 7 Dec 00:10 IST starts a new one.
    expect(periodStart("weekly", new Date("2026-12-06T18:20:00Z")).toISOString()).toBe(
      "2026-11-29T18:30:00.000Z",
    );
    expect(periodStart("weekly", new Date("2026-12-06T18:40:00Z")).toISOString()).toBe(
      "2026-12-06T18:30:00.000Z",
    );
  });

  it("months start on the 1st IST; all-time is the epoch", () => {
    expect(periodStart("monthly", new Date("2026-12-31T20:00:00Z")).toISOString()).toBe(
      "2026-12-31T18:30:00.000Z", // already 1 Jan 2027 in IST
    );
    expect(periodStart("monthly", new Date("2026-12-15T00:00:00Z")).toISOString()).toBe(
      "2026-11-30T18:30:00.000Z",
    );
    expect(periodStart("all_time").getTime()).toBe(0);
  });
});

describe("leaderboardQuerySchema", () => {
  it("defaults to the weekly board and rejects unknown periods", () => {
    expect(leaderboardQuerySchema.parse({})).toEqual({ period: "weekly", page: 1, pageSize: 50 });
    expect(leaderboardQuerySchema.safeParse({ period: "daily" }).success).toBe(false);
  });
});

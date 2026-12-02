import { istToday, periodsToBuild } from "./leaderboard-compute.service.js";

describe("periodsToBuild", () => {
  it("builds current and previous week/month plus all-time", () => {
    const now = new Date("2026-12-03T04:30:00Z"); // Thu 3 Dec IST
    expect(periodsToBuild(now).map((p) => `${p.period}@${p.start.toISOString()}`)).toEqual([
      "weekly@2026-11-29T18:30:00.000Z",
      "weekly@2026-11-22T18:30:00.000Z",
      "monthly@2026-11-30T18:30:00.000Z",
      "monthly@2026-10-31T18:30:00.000Z",
      "all_time@1970-01-01T00:00:00.000Z",
    ]);
  });
});

describe("istToday", () => {
  it("rolls over at IST midnight", () => {
    expect(istToday(new Date("2026-12-06T18:29:00Z"))).toBe("2026-12-06");
    expect(istToday(new Date("2026-12-06T18:31:00Z"))).toBe("2026-12-07");
  });
});

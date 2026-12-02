import { REWARD_SETTING_DEFAULTS } from "@repo/types";
import { type PrismaService } from "../../prisma/prisma.service.js";
import { SettingsService } from "./settings.service.js";

function make(rows: { key: string; value: unknown }[]) {
  const findMany = vi.fn().mockResolvedValue(rows);
  const prisma = { setting: { findMany } } as unknown as PrismaService;
  return { svc: new SettingsService(prisma), findMany };
}

describe("SettingsService", () => {
  it("uses defaults for missing keys and stored values otherwise", async () => {
    const { svc } = make([{ key: "max_redeem_percent", value: 30 }]);
    expect(await svc.rewards()).toEqual({ ...REWARD_SETTING_DEFAULTS, max_redeem_percent: 30 });
  });

  it("falls back to defaults if a stored value is invalid", async () => {
    const { svc } = make([{ key: "max_redeem_percent", value: 500 }]);
    expect(await svc.rewards()).toEqual(REWARD_SETTING_DEFAULTS);
  });

  it("caches reads until cleared", async () => {
    const { svc, findMany } = make([]);
    await svc.rewards();
    await svc.rewards();
    expect(findMany).toHaveBeenCalledTimes(1);
    svc.clearCache();
    await svc.rewards();
    expect(findMany).toHaveBeenCalledTimes(2);
  });
});

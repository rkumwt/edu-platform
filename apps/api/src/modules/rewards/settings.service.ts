import { Injectable } from "@nestjs/common";
import { REWARD_SETTING_DEFAULTS, type RewardSettings, rewardSettingsSchema } from "@repo/types";
import { type Prisma } from "../../generated/prisma/client.js";
import { PrismaService } from "../../prisma/prisma.service.js";

const CACHE_MS = 30_000;

/**
 * Referral & points settings from the `settings` table, falling back to
 * REWARD_SETTING_DEFAULTS. Cached briefly per process; updates through this
 * service clear the cache immediately.
 */
@Injectable()
export class SettingsService {
  private cache: { value: RewardSettings; at: number } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async rewards(): Promise<RewardSettings> {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.value;
    const keys = Object.keys(REWARD_SETTING_DEFAULTS);
    const rows = await this.prisma.setting.findMany({ where: { key: { in: keys } } });
    const merged: Record<string, unknown> = { ...REWARD_SETTING_DEFAULTS };
    for (const r of rows) merged[r.key] = r.value;
    // A bad stored value falls back to the default rather than breaking checkout.
    const parsed = rewardSettingsSchema.safeParse(merged);
    const value = parsed.success ? parsed.data : REWARD_SETTING_DEFAULTS;
    this.cache = { value, at: Date.now() };
    return value;
  }

  async updateRewards(input: Partial<RewardSettings>, adminId: string): Promise<RewardSettings> {
    const entries = Object.entries(input).filter(([, v]) => v !== undefined);
    await this.prisma.$transaction(
      entries.map(([key, value]) =>
        this.prisma.setting.upsert({
          where: { key },
          create: { key, value: value as Prisma.InputJsonValue, updatedById: adminId },
          update: { value: value as Prisma.InputJsonValue, updatedById: adminId },
        }),
      ),
    );
    this.cache = null;
    return this.rewards();
  }

  clearCache(): void {
    this.cache = null;
  }
}

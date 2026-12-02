import { HttpCode, Post } from "@nestjs/common";
import { AdminController, Audit, RequirePermissions } from "../admin/access/decorators.js";
import { LeaderboardsScheduler } from "./leaderboards.processor.js";

@AdminController("leaderboards")
export class LeaderboardsAdminController {
  constructor(private readonly scheduler: LeaderboardsScheduler) {}

  /** Queue a rebuild now instead of waiting for the 15-minute schedule. */
  @Post("recompute")
  @HttpCode(202)
  @RequirePermissions("settings.manage")
  @Audit("leaderboards.recompute", "leaderboard")
  async recompute() {
    await this.scheduler.runNow();
    return { queued: true };
  }
}

import { Module } from "@nestjs/common";
import { AdminModule } from "../admin/admin.module.js";
import { AuthCoreModule } from "../auth/auth-core.module.js";
import { CoreModule } from "../core.module.js";
import { LeaderboardComputeService } from "../leaderboards/leaderboard-compute.service.js";
import { SeedService } from "../seed/seed.service.js";

/** Everything the CLI needs: infrastructure but no HTTP server. */
@Module({
  imports: [CoreModule, AuthCoreModule, AdminModule],
  providers: [SeedService, LeaderboardComputeService],
})
export class CliModule {}

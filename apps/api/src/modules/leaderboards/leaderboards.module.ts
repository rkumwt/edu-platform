import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { QUEUES } from "../../redis/queue.module.js";
import { LeaderboardComputeService } from "./leaderboard-compute.service.js";
import { LeaderboardsAdminController } from "./leaderboards-admin.controller.js";
import { LeaderboardsController } from "./leaderboards.controller.js";
import { LeaderboardsProcessor, LeaderboardsScheduler } from "./leaderboards.processor.js";
import { LeaderboardsService } from "./leaderboards.service.js";

@Module({
  imports: [BullModule.registerQueue({ name: QUEUES.LEADERBOARDS })],
  controllers: [LeaderboardsController, LeaderboardsAdminController],
  providers: [
    LeaderboardComputeService,
    LeaderboardsService,
    LeaderboardsProcessor,
    LeaderboardsScheduler,
  ],
  exports: [LeaderboardComputeService, LeaderboardsScheduler],
})
export class LeaderboardsModule {}

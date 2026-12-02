import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { QUEUES } from "../../redis/queue.module.js";
import { RewardsAdminController } from "./admin/rewards-admin.controller.js";
import { AffiliatesService } from "./affiliates.service.js";
import { PointsService } from "./points.service.js";
import { ReferralsService } from "./referrals.service.js";
import { RewardsController } from "./rewards.controller.js";
import { RewardsProcessor, RewardsScheduler } from "./rewards.processor.js";
import { SettingsService } from "./settings.service.js";

@Module({
  imports: [BullModule.registerQueue({ name: QUEUES.REWARDS })],
  controllers: [RewardsController, RewardsAdminController],
  providers: [
    SettingsService,
    PointsService,
    ReferralsService,
    AffiliatesService,
    RewardsProcessor,
    RewardsScheduler,
  ],
  exports: [SettingsService, PointsService, ReferralsService],
})
export class RewardsModule {}

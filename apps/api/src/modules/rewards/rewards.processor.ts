import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import { Injectable, Logger, type OnApplicationBootstrap } from "@nestjs/common";
import { type Job, type Queue } from "bullmq";
import { AppConfigService } from "../../config/app-config.service.js";
import { QUEUES } from "../../redis/queue.module.js";
import { PointsService } from "./points.service.js";
import { ReferralsService } from "./referrals.service.js";

export const REWARD_JOBS = {
  EXPIRE_POINTS: "expire-points",
  RELEASE_REFERRALS: "release-referrals",
  RELEASE_ABANDONED: "release-abandoned-points",
} as const;

@Processor(QUEUES.REWARDS)
export class RewardsProcessor extends WorkerHost {
  private readonly logger = new Logger(RewardsProcessor.name);

  constructor(
    private readonly points: PointsService,
    private readonly referrals: ReferralsService,
  ) {
    super();
  }

  async process(job: Job): Promise<number> {
    let n = 0;
    if (job.name === REWARD_JOBS.EXPIRE_POINTS) n = await this.points.expireDue();
    else if (job.name === REWARD_JOBS.RELEASE_REFERRALS) n = await this.referrals.releaseDue();
    else if (job.name === REWARD_JOBS.RELEASE_ABANDONED) n = await this.points.releaseAbandoned();
    if (n) this.logger.log({ job: job.name, count: n }, "Rewards job done");
    return n;
  }
}

/** Registers the repeating jobs once per deploy (idempotent upserts). Not in tests. */
@Injectable()
export class RewardsScheduler implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(QUEUES.REWARDS) private readonly queue: Queue,
    private readonly config: AppConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.isTest) return;
    await this.queue.upsertJobScheduler(
      REWARD_JOBS.EXPIRE_POINTS,
      { pattern: "30 0 * * *", tz: "Asia/Kolkata" },
      { name: REWARD_JOBS.EXPIRE_POINTS },
    );
    await this.queue.upsertJobScheduler(
      REWARD_JOBS.RELEASE_REFERRALS,
      { every: 3600_000 },
      { name: REWARD_JOBS.RELEASE_REFERRALS },
    );
    await this.queue.upsertJobScheduler(
      REWARD_JOBS.RELEASE_ABANDONED,
      { every: 30 * 60_000 },
      { name: REWARD_JOBS.RELEASE_ABANDONED },
    );
  }
}

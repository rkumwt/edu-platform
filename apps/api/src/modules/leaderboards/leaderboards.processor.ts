import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import { Injectable, type OnApplicationBootstrap } from "@nestjs/common";
import { type Queue } from "bullmq";
import { AppConfigService } from "../../config/app-config.service.js";
import { QUEUES } from "../../redis/queue.module.js";
import { LeaderboardComputeService } from "./leaderboard-compute.service.js";

export const RECOMPUTE_JOB = "recompute";

@Processor(QUEUES.LEADERBOARDS)
export class LeaderboardsProcessor extends WorkerHost {
  constructor(private readonly compute: LeaderboardComputeService) {
    super();
  }

  async process(): Promise<{ entries: number; stats: number }> {
    return this.compute.recomputeAll();
  }
}

/** Every 15 minutes, plus once at startup so a fresh deploy isn't empty. Not in tests. */
@Injectable()
export class LeaderboardsScheduler implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(QUEUES.LEADERBOARDS) private readonly queue: Queue,
    private readonly config: AppConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.isTest) return;
    await this.queue.upsertJobScheduler(
      RECOMPUTE_JOB,
      { every: 15 * 60_000 },
      { name: RECOMPUTE_JOB },
    );
    await this.queue.add(RECOMPUTE_JOB, {}, { jobId: `startup-${Date.now()}` });
  }

  /** Admin "recompute now". */
  async runNow(): Promise<void> {
    await this.queue.add(RECOMPUTE_JOB, {}, { jobId: `manual-${Date.now()}` });
  }
}

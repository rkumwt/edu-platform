import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import { Injectable, type OnApplicationBootstrap } from "@nestjs/common";
import { type NotificationCategory, type PushPayload } from "@repo/types";
import { type Job, type Queue } from "bullmq";
import { AppConfigService } from "../../config/app-config.service.js";
import { QUEUES } from "../../redis/queue.module.js";
import { BROADCAST_JOB, BroadcastsService } from "./broadcasts.service.js";
import { PushService } from "./push.service.js";
import { RemindersService } from "./reminders.service.js";

export const SEND_JOB = "send";
export const REMINDERS_JOB = "reminders";

export interface SendJobData {
  userId: string;
  payload: PushPayload;
  /** null = ignore preferences (the user's own "send a test"). */
  category: NotificationCategory | null;
}

/**
 * One queue for all push work:
 * - "send": one user, all their devices
 * - "broadcast": an admin notification (fans out inside the job)
 * - "reminders": hourly scan that enqueues "send" jobs
 */
@Processor(QUEUES.NOTIFICATIONS, { concurrency: 5 })
export class NotificationsProcessor extends WorkerHost {
  constructor(
    private readonly push: PushService,
    private readonly broadcasts: BroadcastsService,
    private readonly reminders: RemindersService,
    @InjectQueue(QUEUES.NOTIFICATIONS) private readonly queue: Queue,
  ) {
    super();
  }

  async process(job: Job): Promise<unknown> {
    switch (job.name) {
      case SEND_JOB: {
        const d = job.data as SendJobData;
        return this.push.sendToUser(d.userId, d.payload, d.category);
      }
      case BROADCAST_JOB:
        return this.broadcasts.run((job.data as { broadcastId: string }).broadcastId);
      case REMINDERS_JOB: {
        const due = await this.reminders.collect();
        await this.queue.addBulk(
          due.map((r) => ({
            name: SEND_JOB,
            data: r satisfies SendJobData,
            // Push is best-effort: a couple of retries, not five.
            opts: { attempts: 2 },
          })),
        );
        await this.reminders.prune();
        return { queued: due.length };
      }
      default:
        return null;
    }
  }
}

/** Reminders every hour (not in tests; e2e triggers runNow()). */
@Injectable()
export class RemindersScheduler implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(QUEUES.NOTIFICATIONS) private readonly queue: Queue,
    private readonly config: AppConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.isTest) return;
    await this.queue.upsertJobScheduler(
      REMINDERS_JOB,
      { pattern: "5 * * * *" },
      { name: REMINDERS_JOB },
    );
  }

  async runNow(): Promise<void> {
    await this.queue.add(REMINDERS_JOB, {}, { jobId: `reminders-${Date.now()}` });
  }

  async sendTo(data: SendJobData): Promise<void> {
    await this.queue.add(SEND_JOB, data, { attempts: 2 });
  }
}

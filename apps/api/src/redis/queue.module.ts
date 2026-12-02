import { BullModule } from "@nestjs/bullmq";
import { Global, Module } from "@nestjs/common";
import { AppConfigService } from "../config/app-config.service.js";

/** Queue names live here so producers and processors can't drift apart. */
export const QUEUES = {
  MAIL: "mail",
  /** Finalises test attempts whose time ran out without a submit. */
  ATTEMPTS: "attempts",
  /** Points expiry, referral reward release, abandoned-order point release. */
  REWARDS: "rewards",
  /** Rebuilds leaderboards and user stats every 15 minutes. */
  LEADERBOARDS: "leaderboards",
  /** Web Push: per-user sends, admin broadcasts, hourly reminders. */
  NOTIFICATIONS: "notifications",
} as const;

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        // Workers use blocking commands; BullMQ requires maxRetriesPerRequest: null.
        connection: { url: config.get("REDIS_URL"), maxRetriesPerRequest: null },
        // Keys look like "edu:mail:<jobId>" so they're easy to spot in redis-cli.
        prefix: "edu",
        defaultJobOptions: {
          attempts: 5,
          backoff: { type: "exponential", delay: 5_000 },
          // Keep recent history for debugging without letting Redis grow forever.
          removeOnComplete: { age: 24 * 3600, count: 1000 },
          removeOnFail: { age: 7 * 24 * 3600 },
        },
      }),
    }),
  ],
  exports: [BullModule],
})
export class QueueModule {}

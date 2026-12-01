import { Global, Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { Redis } from "ioredis";
import { AppConfigService } from "../config/app-config.service.js";

/** Inject with `@Inject(REDIS) redis: Redis` for caching, locks, rate data. */
export const REDIS = Symbol("REDIS");

/**
 * General-purpose Redis client. BullMQ opens its own connections (it needs
 * blocking commands), configured in QueueModule from the same REDIS_URL.
 */
@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) =>
        new Redis(config.get("REDIS_URL"), { lazyConnect: false, maxRetriesPerRequest: 3 }),
    },
  ],
  exports: [REDIS],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async onApplicationShutdown(): Promise<void> {
    await this.redis.quit();
  }
}

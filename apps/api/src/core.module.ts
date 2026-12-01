import { Module } from "@nestjs/common";
import { AppConfigModule } from "./config/config.module.js";
import { MailModule } from "./mail/mail.module.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { QueueModule } from "./redis/queue.module.js";
import { RedisModule } from "./redis/redis.module.js";
import { StorageModule } from "./storage/storage.module.js";

/**
 * Infrastructure shared by the HTTP app (AppModule) and the CLI (CliModule):
 * config, database, Redis, queues, mail, storage. No HTTP concerns here.
 */
@Module({
  imports: [AppConfigModule, PrismaModule, RedisModule, QueueModule, MailModule, StorageModule],
})
export class CoreModule {}

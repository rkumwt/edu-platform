import "reflect-metadata";
import { Logger, type INestApplicationContext } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { QueueEvents } from "bullmq";
import { CliModule } from "./cli/cli.module.js";
import { AppConfigService } from "./config/app-config.service.js";
import { MailService } from "./mail/mail.service.js";
import { QUEUES } from "./redis/queue.module.js";
import { SeedService } from "./seed/seed.service.js";
import { STORAGE_ADAPTER, type StorageAdapter } from "./storage/storage.types.js";

/**
 * Maintenance commands. Runs the compiled app (dist/) so DI and decorators
 * behave exactly as in the server. Usage (from apps/api):
 *
 *   pnpm cli seed [seederName]   (or: pnpm db:seed)
 *   pnpm cli mail:test you@example.com
 *   pnpm cli storage:test
 */
type Command = (app: INestApplicationContext, args: string[]) => Promise<void>;

const log = new Logger("CLI");

const commands: Record<string, Command> = {
  async seed(app, [only]) {
    const report = await app.get(SeedService).run(undefined, only);
    log.log(`Seed finished: ${report.ran.length} ran, ${report.skipped.length} skipped`);
  },

  async "mail:test"(app, [to]) {
    if (!to) throw new Error("Usage: mail:test <to-address>");
    const config = app.get(AppConfigService);
    const events = new QueueEvents(QUEUES.MAIL, {
      connection: { url: config.get("REDIS_URL") },
      prefix: "edu",
    });
    try {
      await events.waitUntilReady();
      const job = await app.get(MailService).enqueue({
        to,
        subject: "Test email from RPSC Exam Prep",
        html: `<h1>It works</h1><p>Sent through the mail queue at ${new Date().toISOString()}.</p>`,
      });
      log.log(`Queued job ${job.id}; waiting for the worker...`);
      const result = (await job.waitUntilFinished(events, 30_000)) as { messageId: string };
      log.log(`Delivered: ${result.messageId}. Check Mailpit at http://localhost:8025`);
    } finally {
      await events.close();
    }
  },

  async "storage:test"(app) {
    const storage = app.get<StorageAdapter>(STORAGE_ADAPTER);
    const key = `smoke-tests/${Date.now()}.txt`;
    await storage.put(key, Buffer.from(`Storage test at ${new Date().toISOString()}\n`), {
      contentType: "text/plain",
    });
    log.log(`Stored ${key} with the "${storage.driver}" driver`);
    log.log(`Signed URL: ${await storage.getSignedUrl(key)}`);
  },
};

async function main(): Promise<void> {
  const [name, ...args] = process.argv.slice(2);
  const command = name ? commands[name] : undefined;
  if (!command) {
    console.error(`Usage: pnpm cli <command>\nCommands: ${Object.keys(commands).join(", ")}`);
    process.exit(1);
  }
  const app = await NestFactory.createApplicationContext(CliModule, {
    logger: ["log", "warn", "error"],
  });
  app.enableShutdownHooks();
  try {
    await command(app, args);
  } finally {
    await app.close();
  }
}

main().catch((err: unknown) => {
  log.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

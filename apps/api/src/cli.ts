import "reflect-metadata";
import { Logger, type INestApplicationContext } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { QueueEvents } from "bullmq";
import { generateVAPIDKeys } from "web-push";
import { SUPER_ADMIN_ROLE, emailSchema } from "@repo/types";
import { AdminsService } from "./modules/admin/admins/admins.service.js";
import { CliModule } from "./cli/cli.module.js";
import { LeaderboardComputeService } from "./modules/leaderboards/leaderboard-compute.service.js";
import { PrismaService } from "./prisma/prisma.service.js";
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
 *   pnpm cli admin:invite-super you@example.com
 *   pnpm cli leaderboards:recompute
 *   pnpm cli push:vapid          (prints a new Web Push key pair; no DB needed)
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

  /**
   * Bootstraps the first Super Admin (or recovers a lost one): creates a
   * Super Admin invite, emails it and prints the link. Shell access to the
   * server is the authority here, so no admin session is needed.
   */
  async "admin:invite-super"(app, [rawEmail]) {
    const email = emailSchema.safeParse(rawEmail);
    if (!email.success) throw new Error("Usage: admin:invite-super <email>");
    const prisma = app.get(PrismaService);
    const role = await prisma.role.findUnique({ where: { name: SUPER_ADMIN_ROLE } });
    if (!role) throw new Error("Super Admin role missing: run `pnpm db:seed` first");
    const existing = await prisma.adminProfile.count({
      where: { status: "active", roleId: role.id },
    });
    if (existing > 0)
      log.warn(`${existing} active Super Admin(s) already exist; creating another invite anyway.`);
    const invite = await app
      .get(AdminsService)
      .invite(null, { email: email.data, roleId: role.id, examIds: [] });
    log.log(`Super Admin invite for ${invite.email} (expires ${invite.expiresAt}):`);
    log.log(invite.url);
  },

  /** Rebuilds leaderboards and student stats now, in this process. */
  async "leaderboards:recompute"(app) {
    const started = Date.now();
    await app.get(LeaderboardComputeService).recomputeAll(new Date());
    log.log(`Leaderboards and stats rebuilt in ${Date.now() - started} ms`);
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

/** Prints a VAPID key pair for apps/api/.env. Doesn't boot the app. */
function printVapidKeys(): void {
  const { publicKey, privateKey } = generateVAPIDKeys();
  console.log(`VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_KEY=${privateKey}`);
  console.error("Add these to apps/api/.env and keep the private key secret.");
}

async function main(): Promise<void> {
  const [name, ...args] = process.argv.slice(2);
  if (name === "push:vapid") return printVapidKeys();
  const command = name ? commands[name] : undefined;
  if (!command) {
    console.error(
      `Usage: pnpm cli <command>\nCommands: ${[...Object.keys(commands), "push:vapid"].join(", ")}`,
    );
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

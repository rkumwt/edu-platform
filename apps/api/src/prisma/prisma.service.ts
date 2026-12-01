import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { AppConfigService } from "../config/app-config.service.js";
import { PrismaClient } from "../generated/prisma/client.js";
import { softDeleteExtension } from "./soft-delete.extension.js";

/**
 * One PrismaClient (= one connection pool) per process.
 *
 * - `this.prisma.db.<model>`: use this in feature code. It has the
 *   soft-delete extension, so deleted rows are hidden from reads.
 * - `this.prisma.<model>` / `$queryRaw` / `$transaction`: the raw client,
 *   for admin views that must see deleted rows, raw SQL (ranks, window
 *   functions) and transactions. Both share the same pool.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  readonly db;

  constructor(config: AppConfigService) {
    // Prisma 7 talks to Postgres through a driver adapter (node-postgres here)
    // instead of a bundled Rust engine.
    super({ adapter: new PrismaPg({ connectionString: config.get("DATABASE_URL") }) });
    this.db = this.$extends(softDeleteExtension);
  }

  async onModuleInit(): Promise<void> {
    // Connect eagerly so a bad DATABASE_URL fails at boot, not on the first request.
    await this.$connect();
    this.logger.log("Connected to PostgreSQL");
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}

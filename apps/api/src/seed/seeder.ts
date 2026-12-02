import { type PrismaService } from "../prisma/prisma.service.js";

export interface SeedContext {
  prisma: PrismaService;
  log: (message: string) => void;
}

/**
 * A seeder must be idempotent (use upserts), because reference-data seeders
 * run on every `db:seed`. Set `once: true` for data that should only ever be
 * inserted a single time (e.g. demo content) — it's skipped once recorded in
 * the seed_runs table.
 */
export interface Seeder {
  name: string;
  once?: boolean;
  /** Sample data for development: skipped in production unless SEED_DEMO=true. */
  demo?: boolean;
  run(ctx: SeedContext): Promise<void>;
}

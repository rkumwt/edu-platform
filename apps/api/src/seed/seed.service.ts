import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { type Seeder } from "./seeder.js";
import { SEEDERS } from "./seeders/index.js";

export interface SeedReport {
  ran: string[];
  skipped: string[];
}

@Injectable()
export class SeedService {
  private readonly logger = new Logger("Seed");

  constructor(private readonly prisma: PrismaService) {}

  async run(seeders: Seeder[] = SEEDERS, only?: string): Promise<SeedReport> {
    const report: SeedReport = { ran: [], skipped: [] };
    const selected = only ? seeders.filter((s) => s.name === only) : seeders;
    if (only && selected.length === 0) throw new Error(`Unknown seeder: ${only}`);
    if (selected.length === 0) this.logger.log("No seeders registered yet.");

    // Demo questions/tests/plans must never appear on the live site by accident.
    const skipDemo = process.env.NODE_ENV === "production" && process.env.SEED_DEMO !== "true";

    for (const seeder of selected) {
      if (seeder.demo && skipDemo) {
        report.skipped.push(seeder.name);
        this.logger.log(`- ${seeder.name}: skipped (demo data; set SEED_DEMO=true to include)`);
        continue;
      }
      const previous = await this.prisma.seedRun.findUnique({ where: { name: seeder.name } });
      if (seeder.once && previous) {
        report.skipped.push(seeder.name);
        this.logger.log(`- ${seeder.name}: skipped (run-once, already applied)`);
        continue;
      }
      await seeder.run({
        prisma: this.prisma,
        log: (m) => this.logger.log(`  ${seeder.name}: ${m}`),
      });
      await this.prisma.seedRun.upsert({
        where: { name: seeder.name },
        create: { name: seeder.name },
        update: { runCount: { increment: 1 }, lastRunAt: new Date() },
      });
      report.ran.push(seeder.name);
      this.logger.log(`✓ ${seeder.name}`);
    }
    return report;
  }
}

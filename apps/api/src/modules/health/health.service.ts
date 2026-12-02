import { Inject, Injectable } from "@nestjs/common";
import { type HealthResponse } from "@repo/types";
import { Redis } from "ioredis";
import { PrismaService } from "../../prisma/prisma.service.js";
import { REDIS } from "../../redis/redis.module.js";

const CHECK_TIMEOUT_MS = 2_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms).unref()),
  ]);
}

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async check(): Promise<HealthResponse> {
    const [database, redis] = await Promise.all([
      this.probe(() => this.prisma.$queryRaw`SELECT 1`),
      this.probe(() => this.redis.ping()),
    ]);
    return {
      status: database === "up" && redis === "up" ? "ok" : "error",
      service: "api",
      uptimeSec: Math.round(process.uptime() * 100) / 100,
      timestamp: new Date().toISOString(),
      checks: { database, redis },
    };
  }

  private async probe(fn: () => Promise<unknown>): Promise<"up" | "down"> {
    try {
      await withTimeout(fn(), CHECK_TIMEOUT_MS);
      return "up";
    } catch {
      return "down";
    }
  }
}

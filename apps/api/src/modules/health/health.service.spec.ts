import { healthResponseSchema } from "@repo/types";
import { type Redis } from "ioredis";
import { type PrismaService } from "../../prisma/prisma.service.js";
import { HealthService } from "./health.service.js";

function make({ dbOk, redisOk }: { dbOk: boolean; redisOk: boolean }) {
  const prisma = {
    $queryRaw: vi.fn(() =>
      dbOk ? Promise.resolve([{ "?column?": 1 }]) : Promise.reject(new Error("down")),
    ),
  } as unknown as PrismaService;
  const redis = {
    ping: vi.fn(() => (redisOk ? Promise.resolve("PONG") : Promise.reject(new Error("down")))),
  } as unknown as Redis;
  return new HealthService(prisma, redis);
}

describe("HealthService", () => {
  it("is ok when everything is up", async () => {
    const result = await make({ dbOk: true, redisOk: true }).check();
    expect(healthResponseSchema.parse(result)).toMatchObject({
      status: "ok",
      checks: { database: "up", redis: "up" },
    });
  });

  it("reports which dependency is down", async () => {
    const result = await make({ dbOk: false, redisOk: true }).check();
    expect(result).toMatchObject({ status: "error", checks: { database: "down", redis: "up" } });
  });
});

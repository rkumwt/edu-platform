import { type PrismaService } from "../prisma/prisma.service.js";
import { type Seeder } from "./seeder.js";
import { SeedService } from "./seed.service.js";

function fakePrisma(existing: string[]) {
  return {
    seedRun: {
      findUnique: vi.fn(({ where }: { where: { name: string } }) =>
        Promise.resolve(existing.includes(where.name) ? { name: where.name } : null),
      ),
      upsert: vi.fn(() => Promise.resolve({})),
    },
  } as unknown as PrismaService;
}

const seeder = (name: string, once = false): Seeder & { run: ReturnType<typeof vi.fn> } => ({
  name,
  once,
  run: vi.fn(() => Promise.resolve()),
});

describe("SeedService", () => {
  it("runs seeders in order and records each run", async () => {
    const prisma = fakePrisma([]);
    const a = seeder("a");
    const b = seeder("b");
    const report = await new SeedService(prisma).run([a, b]);
    expect(report).toEqual({ ran: ["a", "b"], skipped: [] });
    expect(prisma.seedRun.upsert).toHaveBeenCalledTimes(2);
  });

  it("re-runs normal seeders but skips run-once seeders already applied", async () => {
    const prisma = fakePrisma(["ref", "demo"]);
    const ref = seeder("ref");
    const demo = seeder("demo", true);
    const report = await new SeedService(prisma).run([ref, demo]);
    expect(report).toEqual({ ran: ["ref"], skipped: ["demo"] });
    expect(demo.run).not.toHaveBeenCalled();
  });

  it("can run a single seeder by name", async () => {
    const a = seeder("a");
    const b = seeder("b");
    await new SeedService(fakePrisma([])).run([a, b], "b");
    expect(a.run).not.toHaveBeenCalled();
    expect(b.run).toHaveBeenCalled();
  });

  it("does not record a seeder that failed", async () => {
    const prisma = fakePrisma([]);
    const bad = seeder("bad");
    bad.run.mockRejectedValueOnce(new Error("boom"));
    await expect(new SeedService(prisma).run([bad])).rejects.toThrow("boom");
    expect(prisma.seedRun.upsert).not.toHaveBeenCalled();
  });
});

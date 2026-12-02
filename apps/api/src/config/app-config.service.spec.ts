import { ConfigModule } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppConfigService } from "./app-config.service.js";
import { validateEnv } from "./env.schema.js";

const required = {
  TWO_FACTOR_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString("base64"),
  JWT_ACCESS_SECRET: "x".repeat(40),
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  REDIS_URL: "redis://localhost:6379",
  STORAGE_SIGNING_SECRET: "s".repeat(40),
};

async function load(env: Record<string, string>) {
  for (const [k, v] of Object.entries({ ...required, ...env })) vi.stubEnv(k, v);
  const mod = await Test.createTestingModule({
    imports: [ConfigModule.forRoot({ ignoreEnvFile: true, validate: validateEnv })],
    providers: [AppConfigService],
  }).compile();
  return mod.get(AppConfigService);
}

describe("AppConfigService", () => {
  // ConfigModule writes validated defaults back into process.env: undo that too.
  const snapshot = { ...process.env };
  afterEach(() => {
    vi.unstubAllEnvs();
    for (const key of Object.keys(process.env)) if (!(key in snapshot)) delete process.env[key];
  });

  // Docker's env_file turns `GOOGLE_CLIENT_ID=` into an empty env var.
  it("reads blank optional variables as unset", async () => {
    const config = await load({ GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "  " });
    expect(config.get("GOOGLE_CLIENT_ID")).toBeUndefined();
    expect(config.googleEnabled).toBe(false);
  });

  it("returns validated, typed values", async () => {
    const config = await load({ API_PORT: "4100", LOG_LEVEL: "" });
    expect(config.get("API_PORT")).toBe(4100);
    expect(config.get("LOG_LEVEL")).toBe("info");
  });
});

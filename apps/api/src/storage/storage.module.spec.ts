import { validateEnv } from "../config/env.schema.js";
import { createStorageAdapter } from "./storage.module.js";

const db = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  JWT_ACCESS_SECRET: "j".repeat(32),
  TWO_FACTOR_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
};

describe("createStorageAdapter", () => {
  it("builds the local driver by default", () => {
    const env = validateEnv({ ...db, STORAGE_SIGNING_SECRET: "s".repeat(32) });
    expect(createStorageAdapter(env).driver).toBe("local");
  });

  it("builds the s3 driver", () => {
    const env = validateEnv({ ...db, STORAGE_DRIVER: "s3", S3_BUCKET: "b" });
    expect(createStorageAdapter(env).driver).toBe("s3");
  });
});

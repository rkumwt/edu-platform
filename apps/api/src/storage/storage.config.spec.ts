import { loadStorageEnv } from "./storage.config.js";
import { createStorageAdapter } from "./storage.module.js";

const secret = "s".repeat(32);

describe("storage config", () => {
  it("defaults to the local driver", () => {
    const env = loadStorageEnv({ STORAGE_SIGNING_SECRET: secret });
    expect(env.STORAGE_DRIVER).toBe("local");
    expect(createStorageAdapter(env).driver).toBe("local");
  });

  it("requires a 32+ char signing secret for local", () => {
    expect(() => loadStorageEnv({ STORAGE_SIGNING_SECRET: "short" })).toThrow(
      /STORAGE_SIGNING_SECRET/,
    );
  });

  it("requires S3_BUCKET for s3", () => {
    expect(() => loadStorageEnv({ STORAGE_DRIVER: "s3" })).toThrow(/S3_BUCKET/);
  });

  it("requires S3 keys to be set together", () => {
    expect(() =>
      loadStorageEnv({ STORAGE_DRIVER: "s3", S3_BUCKET: "b", S3_ACCESS_KEY_ID: "id" }),
    ).toThrow(/S3_SECRET_ACCESS_KEY/);
  });

  it("builds the s3 driver without needing the local secret", () => {
    const env = loadStorageEnv({
      STORAGE_DRIVER: "s3",
      S3_BUCKET: "b",
      S3_FORCE_PATH_STYLE: "true",
    });
    expect(env.S3_FORCE_PATH_STYLE).toBe(true);
    expect(createStorageAdapter(env).driver).toBe("s3");
  });

  it("treats blank values (KEY= in .env) as unset", () => {
    const env = loadStorageEnv({
      STORAGE_SIGNING_SECRET: secret,
      STORAGE_DRIVER: "",
      S3_ENDPOINT: "",
      S3_BUCKET: " ",
      S3_FORCE_PATH_STYLE: "",
    });
    expect(env.STORAGE_DRIVER).toBe("local");
    expect(env.S3_ENDPOINT).toBeUndefined();
    expect(env.S3_FORCE_PATH_STYLE).toBe(false);
  });

  it("rejects unknown drivers", () => {
    expect(() => loadStorageEnv({ STORAGE_DRIVER: "minio" })).toThrow(/STORAGE_DRIVER/);
  });
});

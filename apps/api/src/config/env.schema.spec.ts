import { validateEnv } from "./env.schema.js";

const base = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  STORAGE_SIGNING_SECRET: "s".repeat(32),
  JWT_ACCESS_SECRET: "j".repeat(32),
  TWO_FACTOR_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
};

describe("validateEnv", () => {
  it("applies defaults", () => {
    const env = validateEnv(base);
    expect(env.API_PORT).toBe(4000);
    expect(env.NODE_ENV).toBe("development");
    expect(env.CORS_ORIGINS).toEqual(["http://localhost:3000", "http://localhost:3001"]);
    expect(env.STORAGE_DRIVER).toBe("local");
    expect(env.SMTP_SECURE).toBe(false);
  });

  it("requires DATABASE_URL and rejects non-postgres URLs", () => {
    expect(() => validateEnv({ ...base, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
    expect(() => validateEnv({ ...base, DATABASE_URL: "mysql://x@y/z" })).toThrow(/DATABASE_URL/);
  });

  it("coerces numbers and splits CORS origins", () => {
    const env = validateEnv({
      ...base,
      API_PORT: "5000",
      CORS_ORIGINS: "https://a.com, https://b.com",
    });
    expect(env.API_PORT).toBe(5000);
    expect(env.CORS_ORIGINS).toEqual(["https://a.com", "https://b.com"]);
  });

  it("treats blank values as unset", () => {
    const env = validateEnv({ ...base, S3_ENDPOINT: "", API_PORT: " ", SMTP_USER: "" });
    expect(env.S3_ENDPOINT).toBeUndefined();
    expect(env.API_PORT).toBe(4000);
  });

  it("requires a long signing secret for local storage", () => {
    expect(() => validateEnv({ ...base, STORAGE_SIGNING_SECRET: "short" })).toThrow(
      /STORAGE_SIGNING_SECRET/,
    );
  });

  it("requires S3_BUCKET for s3 storage, and no local secret", () => {
    expect(() =>
      validateEnv({
        DATABASE_URL: base.DATABASE_URL,
        JWT_ACCESS_SECRET: base.JWT_ACCESS_SECRET,
        TWO_FACTOR_ENCRYPTION_KEY: base.TWO_FACTOR_ENCRYPTION_KEY,
        STORAGE_DRIVER: "s3",
      }),
    ).toThrow(/S3_BUCKET/);
    const env = validateEnv({
      DATABASE_URL: base.DATABASE_URL,
      JWT_ACCESS_SECRET: base.JWT_ACCESS_SECRET,
      TWO_FACTOR_ENCRYPTION_KEY: base.TWO_FACTOR_ENCRYPTION_KEY,
      STORAGE_DRIVER: "s3",
      S3_BUCKET: "b",
    });
    expect(env.STORAGE_DRIVER).toBe("s3");
  });

  it("requires paired credentials", () => {
    expect(() => validateEnv({ ...base, SMTP_USER: "u" })).toThrow(/SMTP_PASS/);
    expect(() => validateEnv({ ...base, S3_ACCESS_KEY_ID: "k" })).toThrow(/S3_SECRET_ACCESS_KEY/);
  });

  it("requires Google settings together", () => {
    expect(() => validateEnv({ ...base, GOOGLE_CLIENT_ID: "id" })).toThrow(/GOOGLE_CLIENT_ID/);
    const env = validateEnv({
      ...base,
      GOOGLE_CLIENT_ID: "id",
      GOOGLE_CLIENT_SECRET: "secret",
      GOOGLE_CALLBACK_URL: "http://localhost:4000/api/v1/auth/google/callback",
    });
    expect(env.GOOGLE_CLIENT_ID).toBe("id");
  });

  it("derives cookie security from NODE_ENV unless set", async () => {
    const { cookieSecure } = await import("./env.schema.js");
    expect(cookieSecure({ NODE_ENV: "production", COOKIE_SECURE: undefined })).toBe(true);
    expect(cookieSecure({ NODE_ENV: "development", COOKIE_SECURE: undefined })).toBe(false);
    expect(cookieSecure({ NODE_ENV: "development", COOKIE_SECURE: "true" })).toBe(true);
  });

  it("requires Razorpay keys for razorpay and forbids the mock gateway in production", () => {
    expect(() => validateEnv({ ...base, PAYMENT_GATEWAY: "razorpay" })).toThrow(/RAZORPAY_KEY_ID/);
    expect(
      validateEnv({
        ...base,
        PAYMENT_GATEWAY: "razorpay",
        RAZORPAY_KEY_ID: "rzp_test_x",
        RAZORPAY_KEY_SECRET: "s",
        RAZORPAY_WEBHOOK_SECRET: "w",
      }).PAYMENT_GATEWAY,
    ).toBe("razorpay");
    expect(() => validateEnv({ ...base, NODE_ENV: "production" })).toThrow(/mock gateway/);
  });

  it("strips a trailing slash from WEB_URL", () => {
    expect(validateEnv({ ...base, WEB_URL: "https://example.com/" }).WEB_URL).toBe(
      "https://example.com",
    );
  });

  it("lists every field-level problem at once", () => {
    try {
      validateEnv({ API_PORT: "abc", REDIS_URL: "http://nope" });
      expect.unreachable();
    } catch (err) {
      const msg = (err as Error).message;
      expect(msg).toMatch(/API_PORT/);
      expect(msg).toMatch(/DATABASE_URL/);
      expect(msg).toMatch(/REDIS_URL/);
      expect(msg).toMatch(/JWT_ACCESS_SECRET/);
    }
  });

  describe("production", () => {
    const prod = {
      ...base,
      NODE_ENV: "production",
      PAYMENT_GATEWAY: "razorpay",
      RAZORPAY_KEY_ID: "rzp_live_x",
      RAZORPAY_KEY_SECRET: "secret",
      RAZORPAY_WEBHOOK_SECRET: "whsec",
      WEB_URL: "https://example.in",
      ADMIN_URL: "https://admin.example.in",
      STORAGE_PUBLIC_BASE_URL: "https://api.example.in/api/v1",
      CORS_ORIGINS: "https://example.in,https://admin.example.in",
      COOKIE_DOMAIN: ".example.in",
    };

    it("accepts a complete https configuration", () => {
      expect(validateEnv(prod).COOKIE_DOMAIN).toBe(".example.in");
    });

    it("rejects localhost/http origins and missing cookie domain", () => {
      expect(() => validateEnv({ ...prod, CORS_ORIGINS: "http://localhost:3000" })).toThrow(
        /CORS_ORIGINS/,
      );
      expect(() => validateEnv({ ...prod, WEB_URL: "http://example.in" })).toThrow(/WEB_URL/);
      expect(() => validateEnv({ ...prod, COOKIE_DOMAIN: undefined })).toThrow(/COOKIE_DOMAIN/);
      expect(() => validateEnv({ ...prod, COOKIE_SECURE: "false" })).toThrow(/COOKIE_SECURE/);
    });
  });
});

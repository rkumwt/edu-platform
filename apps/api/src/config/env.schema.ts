import { z } from "zod";
import { STORAGE_DRIVERS } from "../storage/storage.types.js";

const bool = (fallback: "true" | "false") =>
  z
    .enum(["true", "false"])
    .default(fallback)
    .transform((v) => v === "true");

const csv = z.string().transform((s) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean),
);

/**
 * Single source of truth for every env var the API reads. The app refuses to
 * start if anything is missing or malformed. All field-level problems are
 * listed together; cross-field rules (superRefine below) run once the fields
 * themselves are valid. Keep apps/api/.env.example in sync with this file.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    CORS_ORIGINS: csv.default(["http://localhost:3000", "http://localhost:3001"]),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
    /**
     * Express "trust proxy": which hops may set X-Forwarded-For, so req.ip is
     * the real client (used for rate limits and session info). "loopback" for
     * dev; set to the Docker network / cloudflared address in production.
     */
    TRUST_PROXY: z.string().default("loopback"),

    // Public web app URL (email links, OAuth redirects). No trailing slash.
    WEB_URL: z
      .url()
      .default("http://localhost:3000")
      .transform((u) => u.replace(/\/$/, "")),

    // Admin panel URL (invite links). No trailing slash.
    ADMIN_URL: z
      .url()
      .default("http://localhost:3001")
      .transform((u) => u.replace(/\/$/, "")),
    /**
     * 32-byte key (base64) encrypting admins' TOTP secrets at rest.
     * Generate: openssl rand -base64 32. Changing it invalidates every admin's 2FA.
     */
    TWO_FACTOR_ENCRYPTION_KEY: z.string().refine((v) => Buffer.from(v, "base64").length === 32, {
      message: "must be 32 bytes, base64-encoded",
    }),
    /** Shown as the account name in authenticator apps. */
    TOTP_ISSUER: z.string().default("RPSC Exam Prep Admin"),

    // Payments: "mock" (dev/tests only) or "razorpay".
    PAYMENT_GATEWAY: z.enum(["mock", "razorpay"]).default("mock"),
    RAZORPAY_KEY_ID: z.string().optional(),
    RAZORPAY_KEY_SECRET: z.string().optional(),
    RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
    /** Business name shown in Razorpay Checkout and on receipts. */
    BUSINESS_NAME: z.string().default("RPSC Exam Prep"),
    /** Inbox for contact form messages. */
    CONTACT_EMAIL: z.string().email().default("support@localhost"),

    // Web Push (self-hosted, VAPID). Generate with `pnpm cli push:vapid`.
    // Without keys, push is disabled: the web app hides the "enable" button.
    VAPID_PUBLIC_KEY: z.string().optional(),
    VAPID_PRIVATE_KEY: z.string().optional(),
    /** Contact the push services can reach you at: mailto: or https: URL. */
    VAPID_SUBJECT: z
      .string()
      .regex(/^(mailto:|https:\/\/)/, { message: "must start with mailto: or https://" })
      .default("mailto:support@localhost"),

    // Auth
    JWT_ACCESS_SECRET: z.string().min(32, { message: "must be at least 32 characters" }),
    JWT_ACCESS_TTL_SEC: z.coerce.number().int().positive().default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
    /** e.g. ".yourdomain.com" in production; unset in dev (host-only cookies on localhost). */
    COOKIE_DOMAIN: z.string().optional(),
    /** Secure cookies need HTTPS. Defaults to true in production. */
    COOKIE_SECURE: z.enum(["true", "false"]).optional(),
    // Google OAuth: all three or none. Without them the Google routes return 503.
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    GOOGLE_CALLBACK_URL: z.url().optional(),

    // Rate limiting (global default; routes can override with @Throttle)
    THROTTLE_TTL_SEC: z.coerce.number().int().positive().default(60),
    THROTTLE_LIMIT: z.coerce.number().int().positive().default(120),

    // Database
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),

    // Redis (cache + BullMQ queues)
    REDIS_URL: z.url({ protocol: /^rediss?$/ }).default("redis://localhost:6379"),

    // Mail (Mailpit in dev: localhost:1025, no auth)
    SMTP_HOST: z.string().default("localhost"),
    SMTP_PORT: z.coerce.number().int().positive().default(1025),
    SMTP_SECURE: bool("false"),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    MAIL_FROM: z.string().default("RPSC Exam Prep <no-reply@localhost>"),

    // File storage
    STORAGE_DRIVER: z.enum(STORAGE_DRIVERS).default("local"),
    STORAGE_SIGNED_URL_TTL_SEC: z.coerce.number().int().positive().default(900),
    STORAGE_LOCAL_DIR: z.string().default("./storage"),
    STORAGE_PUBLIC_BASE_URL: z.url().default("http://localhost:4000/api/v1"),
    STORAGE_SIGNING_SECRET: z.string().optional(),
    S3_BUCKET: z.string().optional(),
    S3_REGION: z.string().default("ap-south-1"),
    S3_ENDPOINT: z.url().optional(),
    S3_FORCE_PATH_STYLE: bool("false"),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    /** Public base URL for public/* objects (bucket website or CloudFront). Defaults to the bucket URL. */
    S3_PUBLIC_BASE_URL: z.url().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.STORAGE_DRIVER === "local" && (env.STORAGE_SIGNING_SECRET?.length ?? 0) < 32) {
      ctx.addIssue({
        code: "custom",
        path: ["STORAGE_SIGNING_SECRET"],
        message: "must be at least 32 characters when STORAGE_DRIVER=local",
      });
    }
    if (env.STORAGE_DRIVER === "s3" && !env.S3_BUCKET) {
      ctx.addIssue({
        code: "custom",
        path: ["S3_BUCKET"],
        message: "required when STORAGE_DRIVER=s3",
      });
    }
    if (Boolean(env.S3_ACCESS_KEY_ID) !== Boolean(env.S3_SECRET_ACCESS_KEY)) {
      ctx.addIssue({
        code: "custom",
        path: ["S3_SECRET_ACCESS_KEY"],
        message: "S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must be set together",
      });
    }
    if (env.PAYMENT_GATEWAY === "razorpay") {
      for (const key of [
        "RAZORPAY_KEY_ID",
        "RAZORPAY_KEY_SECRET",
        "RAZORPAY_WEBHOOK_SECRET",
      ] as const) {
        if (!env[key])
          ctx.addIssue({
            code: "custom",
            path: [key],
            message: "required when PAYMENT_GATEWAY=razorpay",
          });
      }
    }
    // The mock gateway marks orders paid without real money: never in production.
    if (env.PAYMENT_GATEWAY === "mock" && env.NODE_ENV === "production") {
      ctx.addIssue({
        code: "custom",
        path: ["PAYMENT_GATEWAY"],
        message: "the mock gateway can't be used in production",
      });
    }
    const google = [env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, env.GOOGLE_CALLBACK_URL];
    if (google.some(Boolean) && !google.every(Boolean)) {
      ctx.addIssue({
        code: "custom",
        path: ["GOOGLE_CLIENT_ID"],
        message: "set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_CALLBACK_URL together",
      });
    }
    if (Boolean(env.VAPID_PUBLIC_KEY) !== Boolean(env.VAPID_PRIVATE_KEY)) {
      ctx.addIssue({
        code: "custom",
        path: ["VAPID_PRIVATE_KEY"],
        message: "VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY must be set together",
      });
    }
    // Production: real HTTPS origins only, and cookies shared across subdomains.
    if (env.NODE_ENV === "production") {
      const httpsOnly = (key: keyof typeof env, value: string) => {
        if (!value.startsWith("https://") || /\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(value))
          ctx.addIssue({
            code: "custom",
            path: [key],
            message: "must be an https:// URL in production",
          });
      };
      httpsOnly("WEB_URL", env.WEB_URL);
      httpsOnly("ADMIN_URL", env.ADMIN_URL);
      httpsOnly("STORAGE_PUBLIC_BASE_URL", env.STORAGE_PUBLIC_BASE_URL);
      for (const origin of env.CORS_ORIGINS) httpsOnly("CORS_ORIGINS", origin);
      if (!env.COOKIE_DOMAIN)
        ctx.addIssue({
          code: "custom",
          path: ["COOKIE_DOMAIN"],
          message: 'required in production, e.g. ".yourdomain.com"',
        });
      if (env.COOKIE_SECURE === "false")
        ctx.addIssue({
          code: "custom",
          path: ["COOKIE_SECURE"],
          message: "cookies must be Secure in production",
        });
    }
    if (Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASS)) {
      ctx.addIssue({
        code: "custom",
        path: ["SMTP_PASS"],
        message: "SMTP_USER and SMTP_PASS must be set together",
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Cookie `secure` flag: explicit COOKIE_SECURE wins, else on in production. */
export function cookieSecure(env: Pick<Env, "COOKIE_SECURE" | "NODE_ENV">): boolean {
  return env.COOKIE_SECURE ? env.COOKIE_SECURE === "true" : env.NODE_ENV === "production";
}

/**
 * Parses raw env. Blank values (`KEY=` lines in .env) count as "not set",
 * so defaults apply instead of failing URL/enum checks.
 */
export function validateEnv(raw: Record<string, unknown>): Env {
  const cleaned = Object.fromEntries(
    Object.entries(raw).filter(([, v]) => !(typeof v === "string" && v.trim() === "")),
  );
  const result = envSchema.safeParse(cleaned);
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

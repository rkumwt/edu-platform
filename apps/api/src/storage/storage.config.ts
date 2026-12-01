import { z } from "zod";
import { STORAGE_DRIVERS } from "./storage.types.js";

const booleanString = z
  .enum(["true", "false"])
  .default("false")
  .transform((v) => v === "true");

/**
 * Storage env schema. Phase 1 merges this into the global validated config;
 * until then it is parsed on its own when the StorageModule starts.
 */
export const storageEnvSchema = z
  .object({
    STORAGE_DRIVER: z.enum(STORAGE_DRIVERS).default("local"),
    STORAGE_SIGNED_URL_TTL_SEC: z.coerce.number().int().positive().default(900),

    // local driver
    STORAGE_LOCAL_DIR: z.string().default("./storage"),
    STORAGE_PUBLIC_BASE_URL: z.url().default("http://localhost:4000/api/v1"),
    STORAGE_SIGNING_SECRET: z.string().optional(),

    // s3 driver (AWS S3, or any S3-compatible server via S3_ENDPOINT)
    S3_BUCKET: z.string().optional(),
    S3_REGION: z.string().default("ap-south-1"),
    S3_ENDPOINT: z.url().optional(),
    S3_FORCE_PATH_STYLE: booleanString,
    // Leave empty on AWS to use the default credential chain (IAM role, ~/.aws, env).
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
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
  });

export type StorageEnv = z.infer<typeof storageEnvSchema>;

export function loadStorageEnv(env: NodeJS.ProcessEnv = process.env): StorageEnv {
  // `.env` lines like `S3_ENDPOINT=` arrive as "" — treat blank as "not set"
  // so defaults and optional() apply instead of failing URL/enum checks.
  const cleaned = Object.fromEntries(
    Object.entries(env).filter(([, v]) => v !== undefined && v.trim() !== ""),
  );
  const result = storageEnvSchema.safeParse(cleaned);
  if (!result.success) {
    throw new Error(`Invalid storage configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

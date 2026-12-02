import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateVAPIDKeys } from "web-push";

/** Fresh Web Push keys per run; push e2e delivers to a local HTTP endpoint. */
const vapid = generateVAPIDKeys();

/** Uses the docker-compose Postgres, but a separate database so dev data is never touched. */
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  "postgresql://edu:edu_dev_password@localhost:5432/edu_test?schema=public";

/** Fixed env for e2e runs, independent of the developer's .env. */
export const E2E_ENV = {
  NODE_ENV: "test",
  DATABASE_URL: E2E_DATABASE_URL,
  REDIS_URL: process.env.E2E_REDIS_URL ?? "redis://localhost:6379/1",
  STORAGE_DRIVER: "local",
  STORAGE_LOCAL_DIR: join(tmpdir(), `edu-api-e2e-storage-${process.pid}`),
  STORAGE_PUBLIC_BASE_URL: "http://localhost:4000/api/v1",
  STORAGE_SIGNING_SECRET: "e2e-test-signing-secret-at-least-32-chars",
  CORS_ORIGINS: "http://localhost:3000",
  WEB_URL: "http://web.test",
  ADMIN_URL: "http://admin.test",
  TWO_FACTOR_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString("base64"),
  JWT_ACCESS_SECRET: "e2e-jwt-access-secret-at-least-32-characters",
  // Fake Google app: e2e tests replace the strategy, nothing talks to Google.
  GOOGLE_CLIENT_ID: "e2e-client-id",
  GOOGLE_CLIENT_SECRET: "e2e-client-secret",
  GOOGLE_CALLBACK_URL: "http://localhost:4000/api/v1/auth/google/callback",
  VAPID_PUBLIC_KEY: vapid.publicKey,
  VAPID_PRIVATE_KEY: vapid.privateKey,
  VAPID_SUBJECT: "mailto:e2e@example.com",
};

import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    root: "./",
    include: ["test/**/*.e2e-spec.ts"],
    // Fixed test values so e2e never depends on (or touches) the dev .env.
    env: {
      STORAGE_DRIVER: "local",
      STORAGE_LOCAL_DIR: join(tmpdir(), `edu-api-e2e-storage-${process.pid}`),
      STORAGE_PUBLIC_BASE_URL: "http://localhost:4000/api/v1",
      STORAGE_SIGNING_SECRET: "e2e-test-signing-secret-at-least-32-chars",
    },
  },
});

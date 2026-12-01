import { defineConfig } from "vitest/config";
import { E2E_ENV } from "./test/e2e-env.js";

export default defineConfig({
  test: {
    globals: true,
    root: "./",
    include: ["test/**/*.e2e-spec.ts"],
    globalSetup: ["./test/global-setup.ts"],
    env: E2E_ENV,
    // Suites share one database; run files one at a time.
    fileParallelism: false,
    hookTimeout: 30_000,
  },
});

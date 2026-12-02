import { defineConfig } from "@playwright/test";

/** Admin panel e2e in local Google Chrome. Needs `docker compose up -d`. */
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 90_000,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3001",
    channel: "chrome",
    // Skips API rate limits on the dev server (ignored outside NODE_ENV=development).
    extraHTTPHeaders: { "x-dev-skip-throttle": "1" },
    headless: true,
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "pnpm --dir ../api dev",
      url: "http://localhost:4000/api/v1/health",
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      command: "pnpm dev",
      url: "http://localhost:3001/login",
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});

import { defineConfig } from "@playwright/test";

/**
 * Browser e2e for the critical user flows. Uses the locally installed Google
 * Chrome (channel: "chrome"), so no browser download is needed. Needs
 * `docker compose up -d`; starts the API and web dev servers if they aren't
 * running. Data goes into the dev database with unique emails per run.
 */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_WEB_URL ?? "http://localhost:3000",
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
      url: "http://localhost:3000/en",
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});

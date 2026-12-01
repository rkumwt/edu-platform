import { existsSync } from "node:fs";

/**
 * Loads apps/api/.env into process.env using Node's built-in loader.
 * Imported first in main.ts so every module sees the values.
 * Phase 1 adds full schema validation in a ConfigModule.
 */
if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

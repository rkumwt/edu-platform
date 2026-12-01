import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

// The Prisma CLI doesn't load .env by itself in v7. Use Node's built-in loader
// (no dotenv dependency). Real env vars (Docker, CI) take precedence.
if (existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({
  // A folder: Prisma merges every .prisma file inside it into one schema.
  // One file per domain (user.prisma, auth.prisma, ...); generator and
  // datasource live in schema.prisma.
  schema: "prisma/schema",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // `prisma generate` doesn't need a DB, so don't crash when it's unset (CI, Docker build).
    url: process.env.DATABASE_URL ?? "postgresql://placeholder@localhost:5432/placeholder",
  },
});

import { execFileSync } from "node:child_process";
import pg from "pg";
import { E2E_DATABASE_URL } from "./e2e-env.js";

/**
 * Runs once before the e2e suite: creates the separate test database if it
 * doesn't exist and applies all migrations to it (migrate deploy = exactly
 * what production does, never generates new migrations).
 */
export default async function setup(): Promise<void> {
  const url = new URL(E2E_DATABASE_URL);
  const dbName = url.pathname.slice(1);
  const admin = new URL(url);
  admin.pathname = "/postgres";

  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [
      dbName,
    ]);
    if (!rowCount) await client.query(`CREATE DATABASE "${dbName.replace(/"/g, "")}"`);
  } finally {
    await client.end();
  }

  execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL },
    stdio: "ignore",
  });
}

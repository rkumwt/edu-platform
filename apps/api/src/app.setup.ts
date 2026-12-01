import { type INestApplication, VersioningType } from "@nestjs/common";

/**
 * Shared app wiring used by both `main.ts` and e2e tests, so tests exercise
 * the same prefix/versioning/CORS setup as the real server.
 */
export function configureApp(app: INestApplication): void {
  // Every route lives under /api/v1/... (URI versioning, default version 1).
  app.setGlobalPrefix("api");
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });

  const origins = (process.env.CORS_ORIGINS ?? "http://localhost:3000,http://localhost:3001")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  // credentials: true is needed because auth will use httpOnly cookies (Phase 2).
  app.enableCors({ origin: origins, credentials: true });

  app.enableShutdownHooks();
}

import { type INestApplication, VersioningType } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppConfigService } from "./config/app-config.service.js";

/**
 * Shared app wiring used by both `main.ts` and e2e tests, so tests exercise
 * the same prefix/versioning/CORS setup as the real server.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(AppConfigService);

  // Every route lives under /api/v1/... (URI versioning, default version 1).
  app.setGlobalPrefix("api");
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });

  // credentials: true is needed because auth uses httpOnly cookies (Phase 2).
  app.enableCors({
    origin: config.get("CORS_ORIGINS"),
    credentials: true,
    exposedHeaders: ["x-request-id"],
  });

  app.enableShutdownHooks();
}

/** Swagger UI at /api/docs, never in production. */
export function setupSwagger(app: INestApplication): void {
  const doc = new DocumentBuilder()
    .setTitle("RPSC Exam Prep API")
    .setDescription("Responses are wrapped as { data } / { data, meta }; errors as { error }.")
    .setVersion("1")
    .addCookieAuth("access_token")
    .build();
  SwaggerModule.setup("api/docs", app, () => SwaggerModule.createDocument(app, doc));
}

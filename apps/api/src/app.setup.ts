import { type INestApplication, VersioningType } from "@nestjs/common";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { type Express } from "express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppConfigService } from "./config/app-config.service.js";
import { ConfiguredIoAdapter } from "./modules/qr-login/socket-io.adapter.js";
import { setSocketTrust } from "./modules/qr-login/socket-meta.js";

/**
 * Shared app wiring used by both `main.ts` and e2e tests, so tests exercise
 * the same prefix/versioning/CORS setup as the real server.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(AppConfigService);

  // req.ip comes from X-Forwarded-For only for trusted hops (see TRUST_PROXY).
  const trust = config.get("TRUST_PROXY");
  const express = app.getHttpAdapter().getInstance() as Express;
  express.disable("x-powered-by");
  express.set(
    "trust proxy",
    trust === "true"
      ? true
      : trust === "false"
        ? false
        : /^\d+$/.test(trust)
          ? Number(trust)
          : trust,
  );
  // Security headers. The API returns JSON and files; only the web and admin
  // apps may frame it (PDF viewer), and its images load on those same-site pages.
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          "default-src": ["'self'"],
          "base-uri": ["'none'"],
          "object-src": ["'self'"],
          "frame-ancestors": ["'self'", config.get("WEB_URL"), config.get("ADMIN_URL")],
          // Swagger UI (dev only) needs inline styles/scripts.
          ...(config.isProduction
            ? {}
            : {
                "script-src": ["'self'", "'unsafe-inline'"],
                "style-src": ["'self'", "'unsafe-inline'"],
                "img-src": ["'self'", "data:"],
              }),
        },
      },
      frameguard: false, // replaced by frame-ancestors above
      crossOriginResourcePolicy: { policy: "same-site" },
      crossOriginEmbedderPolicy: false,
      hsts: config.isProduction ? { maxAge: 31_536_000, includeSubDomains: true } : false,
    }),
  );
  // Auth tokens arrive as httpOnly cookies.
  app.use(cookieParser());

  // Every route lives under /api/v1/... (URI versioning, default version 1).
  app.setGlobalPrefix("api");
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });

  // credentials: true is needed because auth uses httpOnly cookies (Phase 2).
  app.enableCors({
    origin: config.get("CORS_ORIGINS"),
    credentials: true,
    exposedHeaders: ["x-request-id"],
  });

  // WebSockets (QR login): same origins, same proxy trust as HTTP.
  app.useWebSocketAdapter(new ConfiguredIoAdapter(app, config.get("CORS_ORIGINS")));
  setSocketTrust(
    express.get("trust proxy fn") as ((addr: string, i: number) => boolean) | undefined,
  );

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

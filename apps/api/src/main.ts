import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module.js";
import { configureApp, setupSwagger } from "./app.setup.js";
import { AppConfigService } from "./config/app-config.service.js";

async function bootstrap() {
  // bufferLogs: hold startup logs until pino is ready, so every line has the same format.
  // rawBody: payment webhooks verify signatures over the exact request bytes.
  const app = await NestFactory.create(AppModule, { bufferLogs: true, rawBody: true });
  app.useLogger(app.get(Logger));
  configureApp(app);

  const config = app.get(AppConfigService);
  if (!config.isProduction) setupSwagger(app);

  const port = config.get("API_PORT");
  await app.listen(port);
  app.get(Logger).log(`API listening on http://localhost:${port}/api/v1`, "Bootstrap");
  if (!config.isProduction)
    app.get(Logger).log(`Swagger: http://localhost:${port}/api/docs`, "Bootstrap");
}

await bootstrap();

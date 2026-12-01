import { randomUUID } from "node:crypto";
import { type IncomingMessage, type ServerResponse } from "node:http";
import { Module } from "@nestjs/common";
import { LoggerModule as PinoLoggerModule } from "nestjs-pino";
import { AppConfigService } from "../../config/app-config.service.js";

const REQUEST_ID_HEADER = "x-request-id";
const SAFE_ID = /^[\w-]{8,64}$/;

/**
 * Request id: reuse the caller's X-Request-Id if it looks safe (so a trace can
 * span web → api), otherwise generate one. It's echoed in the response header,
 * attached to every log line of the request, and included in error bodies.
 */
export function genReqId(req: IncomingMessage, res: ServerResponse): string {
  const incoming = req.headers[REQUEST_ID_HEADER];
  const id = typeof incoming === "string" && SAFE_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader(REQUEST_ID_HEADER, id);
  return id;
}

@Module({
  imports: [
    PinoLoggerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        pinoHttp: {
          level: config.isTest ? "silent" : config.get("LOG_LEVEL"),
          genReqId,
          // Never log credentials.
          redact: {
            paths: ["req.headers.authorization", "req.headers.cookie", 'res.headers["set-cookie"]'],
            censor: "[redacted]",
          },
          autoLogging: { ignore: (req) => req.url?.includes("/health") ?? false },
          // Human-readable logs in dev; JSON lines in production (for log shipping).
          transport:
            config.get("NODE_ENV") === "development"
              ? {
                  target: "pino-pretty",
                  options: { singleLine: true, translateTime: "SYS:HH:MM:ss" },
                }
              : undefined,
        },
      }),
    }),
  ],
})
export class LoggerModule {}

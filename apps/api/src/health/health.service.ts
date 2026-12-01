import { Injectable } from "@nestjs/common";
import { type HealthResponse } from "@repo/types";

@Injectable()
export class HealthService {
  // Phase 1 adds DB and Redis checks here.
  check(): HealthResponse {
    return {
      status: "ok",
      service: "api",
      uptimeSec: Math.round(process.uptime() * 100) / 100,
      timestamp: new Date().toISOString(),
    };
  }
}

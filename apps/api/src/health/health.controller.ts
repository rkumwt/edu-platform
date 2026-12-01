import { Controller, Get, Res } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import { type HealthResponse } from "@repo/types";
import { type Response } from "express";
import { HealthService } from "./health.service.js";

@ApiTags("health")
@Controller("health")
@SkipThrottle()
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /** 200 when every dependency is up, 503 otherwise (Docker/Cloudflare use the status code). */
  @Get()
  @ApiOperation({ summary: "Liveness + database/Redis checks" })
  async check(@Res({ passthrough: true }) res: Response): Promise<HealthResponse> {
    const result = await this.health.check();
    if (result.status !== "ok") res.status(503);
    return result;
  }
}

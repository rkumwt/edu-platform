import { Controller, Get, Param, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { pointsHistoryQuerySchema } from "@repo/types";
import { type AuthUser } from "../auth/auth.types.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import { Public } from "../auth/decorators/public.decorator.js";
import { Paginated } from "../../common/pagination/pagination.js";
import { createZodDto } from "../../common/pipes/zod-validation.pipe.js";
import { PointsService } from "./points.service.js";
import { ReferralsService } from "./referrals.service.js";

class HistoryQueryDto extends createZodDto(pointsHistoryQuerySchema) {}

@ApiTags("rewards")
@Controller()
export class RewardsController {
  constructor(
    private readonly points: PointsService,
    private readonly referrals: ReferralsService,
  ) {}

  @Get("me/points")
  summary(@CurrentUser() user: AuthUser) {
    return this.points.summary(user.id);
  }

  @Get("me/points/history")
  async history(@CurrentUser() user: AuthUser, @Query() q: HistoryQueryDto) {
    const { items, total } = await this.points.history(user.id, q.page, q.pageSize);
    return new Paginated(items, total, q);
  }

  @Get("me/referrals")
  referralSummary(@CurrentUser() user: AuthUser) {
    return this.referrals.summary(user.id);
  }

  /** For the /r/[code] landing page. Rate-limited: codes shouldn't be enumerable. */
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get("referrals/codes/:code")
  codeInfo(@Param("code") code: string) {
    return this.referrals.codeInfo(code.slice(0, 32));
  }
}

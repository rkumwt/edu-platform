import { Controller, Get, Header, Param, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { leaderboardQuerySchema } from "@repo/types";
import { type AuthUser } from "../auth/auth.types.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import { Public } from "../auth/decorators/public.decorator.js";
import { createZodDto } from "../../common/pipes/zod-validation.pipe.js";
import { LeaderboardsService } from "./leaderboards.service.js";

class BoardQueryDto extends createZodDto(leaderboardQuerySchema) {}

@ApiTags("leaderboards")
@Controller()
export class LeaderboardsController {
  constructor(private readonly boards: LeaderboardsService) {}

  /** Public, cacheable (boards are rebuilt every 15 minutes). */
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Header("Cache-Control", "public, max-age=60")
  @Get("public/leaderboards/:examSlug")
  board(@Param("examSlug") examSlug: string, @Query() q: BoardQueryDto) {
    return this.boards.board(examSlug.slice(0, 80), q.period, q.page, q.pageSize);
  }

  /** Public profile: whitelisted fields only. Rate-limited against scraping. */
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Header("Cache-Control", "public, max-age=60")
  @Get("public/profiles/:username")
  profile(@Param("username") username: string) {
    return this.boards.publicProfile(username.slice(0, 40));
  }

  @Get("me/rank")
  myRank(@CurrentUser() user: AuthUser) {
    return this.boards.myRank(user.id);
  }
}

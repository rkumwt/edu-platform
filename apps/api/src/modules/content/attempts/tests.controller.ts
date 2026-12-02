import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { attemptAnswersSchema } from "@repo/types";
import { z } from "zod";
import { type AuthUser } from "../../auth/auth.types.js";
import { CurrentUser, OptionalUser } from "../../auth/decorators/current-user.decorator.js";
import { Public } from "../../auth/decorators/public.decorator.js";
import { createZodDto } from "../../../common/pipes/zod-validation.pipe.js";
import { PaidTest, SubscriptionGuard } from "../../subscriptions/subscription.guard.js";
import { AttemptsService } from "./attempts.service.js";
import { TestsService } from "./tests.service.js";

class TestsQueryDto extends createZodDto(z.object({ exam: z.string().max(80).optional() })) {}
class AnswersDto extends createZodDto(attemptAnswersSchema) {}
class SubmitDto extends createZodDto(attemptAnswersSchema.partial()) {}

@ApiTags("tests")
@Controller()
export class TestsController {
  constructor(
    private readonly tests: TestsService,
    private readonly attempts: AttemptsService,
  ) {}

  @Public()
  @Get("tests")
  list(@Query() q: TestsQueryDto, @OptionalUser() user?: AuthUser) {
    return this.tests.list(user?.id, { examSlug: q.exam });
  }

  /** Tests for the signed-in student's target exams. */
  @Get("me/tests")
  mine(@CurrentUser() user: AuthUser) {
    return this.tests.forUser(user.id);
  }

  @Get("me/attempts")
  myAttempts(@CurrentUser() user: AuthUser) {
    return this.attempts.myAttempts(user.id);
  }

  @Public()
  @Get("tests/:testId")
  get(@Param("testId", ParseUUIDPipe) testId: string, @OptionalUser() user?: AuthUser) {
    return this.tests.get(user?.id, testId);
  }

  /** Start, or resume the running attempt. */
  @Post("tests/:testId/attempts")
  @HttpCode(200)
  @PaidTest("testId")
  @UseGuards(SubscriptionGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  start(@CurrentUser() user: AuthUser, @Param("testId", ParseUUIDPipe) testId: string) {
    return this.attempts.start(user.id, testId);
  }

  @Get("attempts/:id")
  attempt(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.attempts.get(user.id, id);
  }

  /** Autosave (the UI sends changes every few seconds). */
  @Put("attempts/:id/answers")
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  save(
    @CurrentUser() user: AuthUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: AnswersDto,
  ) {
    return this.attempts.saveAnswers(user.id, id, dto.answers);
  }

  @Post("attempts/:id/submit")
  @HttpCode(200)
  submit(
    @CurrentUser() user: AuthUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: SubmitDto,
  ) {
    return this.attempts.submit(user.id, id, dto.answers);
  }

  @Get("attempts/:id/result")
  result(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.attempts.result(user.id, id);
  }
}

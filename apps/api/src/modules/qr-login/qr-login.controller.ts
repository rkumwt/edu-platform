import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  type PipeTransform,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { type MeDto, qrExchangeSchema, qrIdSchema } from "@repo/types";
import { type Request, type Response } from "express";
import { AuthCookies } from "../auth/auth-cookies.js";
import { type AuthUser } from "../auth/auth.types.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import { Public } from "../auth/decorators/public.decorator.js";
import { requestMeta } from "../auth/request-meta.js";
import { createZodDto } from "../../common/pipes/zod-validation.pipe.js";
import { UsersService } from "../users/users.service.js";
import { QrLoginService } from "./qr-login.service.js";

class ExchangeDto extends createZodDto(qrExchangeSchema) {}
/** A malformed id can't exist, so it's simply "not found". */
class QrIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!qrIdSchema.safeParse(value).success)
      throw new NotFoundException({ code: "QR_EXPIRED", message: "This QR code has expired" });
    return value;
  }
}
const IdPipe = new QrIdPipe();
const MINUTE = 60_000;

@ApiTags("auth")
@Controller("auth/qr")
export class QrLoginController {
  constructor(
    private readonly qr: QrLoginService,
    private readonly cookies: AuthCookies,
    private readonly users: UsersService,
  ) {}

  /** Phone: who is asking to sign in? (Also tells the desktop "scanned".) */
  @Get(":id")
  @Throttle({ default: { limit: 20, ttl: MINUTE } })
  describe(@Param("id", IdPipe) id: string) {
    return this.qr.describe(id);
  }

  @Post(":id/approve")
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  async approve(@Param("id", IdPipe) id: string, @CurrentUser() user: AuthUser) {
    await this.qr.approve(id, user.id);
    return { approved: true };
  }

  @Post(":id/reject")
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  async reject(@Param("id", IdPipe) id: string) {
    await this.qr.reject(id);
    return { rejected: true };
  }

  /** Desktop: swap the approval code for a session (cookies on this response). */
  @Public()
  @Post("exchange")
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  async exchange(
    @Body() dto: ExchangeDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MeDto> {
    const { userId, tokens } = await this.qr.exchange(dto.id, dto.code, requestMeta(req));
    this.cookies.set(res, tokens);
    return this.users.getMe(userId);
  }
}

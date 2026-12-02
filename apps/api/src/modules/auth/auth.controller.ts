import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  type MeDto,
  registerSchema,
  resetPasswordSchema,
  type SessionInfo,
  setPasswordSchema,
  tokenSchema,
} from "@repo/types";
import { type Request, type Response } from "express";
import { RawResponse } from "../../common/decorators/raw-response.decorator.js";
import { createZodDto } from "../../common/pipes/zod-validation.pipe.js";
import { AppConfigService } from "../../config/app-config.service.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { UsersService } from "../users/users.service.js";
import { AuthCookies, REFRESH_COOKIE } from "./auth-cookies.js";
import { AuthService } from "./auth.service.js";
import { type AuthUser } from "./auth.types.js";
import { sha256 } from "./crypto.js";
import { CurrentUser, OptionalUser } from "./decorators/current-user.decorator.js";
import { Public } from "./decorators/public.decorator.js";
import {
  GoogleCallbackGuard,
  GoogleStartGuard,
  OAUTH_COOKIE_PATH,
  OAUTH_NONCE_COOKIE,
} from "./google/google-auth.guard.js";
import { type GoogleIdentity } from "./google/google.strategy.js";
import { verifyState } from "./google/oauth-state.js";
import { requestMeta } from "./request-meta.js";
import { AuthError, SessionService } from "./session.service.js";

class RegisterDto extends createZodDto(registerSchema) {}
class LoginDto extends createZodDto(loginSchema) {}
class TokenDto extends createZodDto(tokenSchema) {}
class ForgotPasswordDto extends createZodDto(forgotPasswordSchema) {}
class ResetPasswordDto extends createZodDto(resetPasswordSchema) {}
class SetPasswordDto extends createZodDto(setPasswordSchema) {}
class ChangePasswordDto extends createZodDto(changePasswordSchema) {}

const MINUTE = 60_000;

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly users: UsersService,
    private readonly cookies: AuthCookies,
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  @Public()
  @Post("register")
  @Throttle({ default: { limit: 5, ttl: MINUTE } })
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MeDto> {
    const { userId, tokens } = await this.auth.register(
      dto,
      requestMeta(req),
      dto.preferredLanguage ?? "en",
    );
    this.cookies.set(res, tokens);
    res.status(201);
    return this.users.getMe(userId);
  }

  @Public()
  @Post("login")
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MeDto> {
    const { userId, tokens } = await this.auth.login(dto, requestMeta(req));
    this.cookies.set(res, tokens);
    return this.users.getMe(userId);
  }

  /** Called by the web app when the access token expires (silent refresh). */
  @Public()
  @Post("refresh")
  @HttpCode(200)
  @Throttle({ default: { limit: 60, ttl: MINUTE } })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ expiresInSec: number }> {
    const raw = refreshCookie(req);
    if (!raw) throw new AuthError("SESSION_INVALID", "Please sign in again");
    try {
      const tokens = await this.sessions.rotate(raw, requestMeta(req));
      this.cookies.set(res, tokens);
      return { expiresInSec: tokens.accessExpiresInSec };
    } catch (err) {
      // A race keeps the (newer) cookies the other request set.
      if (!(err instanceof HttpException && codeOf(err) === "REFRESH_RACE"))
        this.cookies.clear(res);
      throw err;
    }
  }

  /** Public: works even with an expired access token (uses the refresh cookie). */
  @Public()
  @Post("logout")
  @HttpCode(204)
  async logout(
    @OptionalUser() user: AuthUser | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (user) {
      await this.sessions.revokeSession(user.id, user.sessionId);
    } else {
      const raw = refreshCookie(req);
      const token = raw
        ? await this.prisma.refreshToken.findUnique({
            where: { tokenHash: sha256(raw) },
            select: { userId: true, familyId: true },
          })
        : null;
      if (token) await this.sessions.revokeSession(token.userId, token.familyId);
    }
    this.cookies.clear(res);
  }

  @Post("logout-all")
  @HttpCode(204)
  async logoutAll(@CurrentUser() user: AuthUser, @Res({ passthrough: true }) res: Response) {
    await this.sessions.revokeAll(user.id);
    this.cookies.clear(res);
  }

  @Get("sessions")
  listSessions(@CurrentUser() user: AuthUser): Promise<SessionInfo[]> {
    return this.sessions.list(user.id, user.sessionId);
  }

  @Delete("sessions/:id")
  @HttpCode(204)
  async revokeSession(
    @CurrentUser() user: AuthUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const revoked = await this.sessions.revokeSession(user.id, id);
    if (!revoked)
      throw new NotFoundException({ code: "SESSION_NOT_FOUND", message: "Session not found" });
    if (id === user.sessionId) this.cookies.clear(res);
  }

  @Public()
  @Post("verify-email")
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: MINUTE } })
  async verifyEmail(@Body() dto: TokenDto): Promise<{ verified: true }> {
    await this.auth.verifyEmail(dto.token);
    return { verified: true };
  }

  @Post("resend-verification")
  @HttpCode(202)
  @Throttle({ default: { limit: 3, ttl: MINUTE } })
  async resendVerification(@CurrentUser() user: AuthUser): Promise<{ sent: true }> {
    await this.auth.resendVerification(user.id);
    return { sent: true };
  }

  @Public()
  @Post("forgot-password")
  @HttpCode(202)
  @Throttle({ default: { limit: 3, ttl: MINUTE } })
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<{ sent: true }> {
    await this.auth.forgotPassword(dto.email);
    return { sent: true };
  }

  @Public()
  @Post("reset-password")
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ reset: true }> {
    await this.auth.resetPassword(dto.token, dto.password);
    this.cookies.clear(res);
    return { reset: true };
  }

  @Post("password/set")
  @HttpCode(200)
  async setPassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: SetPasswordDto,
  ): Promise<{ updated: true }> {
    await this.auth.setPassword(user.id, dto.password);
    return { updated: true };
  }

  @Post("password/change")
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: MINUTE } })
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
  ): Promise<{ updated: true }> {
    await this.auth.changePassword(user.id, user.sessionId, dto.currentPassword, dto.newPassword);
    return { updated: true };
  }

  /** Start Google sign-in. Browser navigation, not fetch: `<a href=".../auth/google?ref=X">`. */
  @Public()
  @Get("google")
  @UseGuards(GoogleStartGuard)
  googleStart(): void {
    // GoogleStartGuard redirects to Google; this never runs.
  }

  @Public()
  @Get("google/callback")
  @UseGuards(GoogleCallbackGuard)
  @RawResponse()
  async googleCallback(
    @Req() req: Request & { googleIdentity?: GoogleIdentity; oauthError?: string },
    @OptionalUser() user: AuthUser | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const web = this.config.get("WEB_URL");
    const cookies = req.cookies as Record<string, unknown>;
    const state = verifyState(
      this.config.get("JWT_ACCESS_SECRET"),
      req.query.state,
      cookies[OAUTH_NONCE_COOKIE],
    );
    res.clearCookie(OAUTH_NONCE_COOKIE, { ...this.cookies.base(), path: OAUTH_COOKIE_PATH });

    const fail = (code: string, path = "/en/login") =>
      res.redirect(302, `${web}${path}?error=${code}`);
    if (!state) return fail("OAUTH_STATE_INVALID");
    if (req.oauthError || !req.googleIdentity) return fail(req.oauthError ?? "GOOGLE_FAILED");
    // Linking must finish in the same signed-in session that started it.
    if (state.m === "link" && user?.id !== state.u) return fail("SESSION_CHANGED", state.d);

    try {
      const outcome = await this.auth.signInWithGoogle(
        req.googleIdentity,
        { mode: state.m, linkUserId: state.u, referralCode: state.r },
        requestMeta(req),
      );
      if (outcome.kind === "linked")
        return res.redirect(302, `${web}${withQuery(state.d, "linked=google")}`);
      this.cookies.set(res, outcome.tokens);
      return res.redirect(
        302,
        `${web}${outcome.created ? withQuery(state.d, "welcome=1") : state.d}`,
      );
    } catch (err) {
      return fail(
        err instanceof HttpException ? (codeOf(err) ?? "GOOGLE_FAILED") : "GOOGLE_FAILED",
        state.m === "link" ? state.d : "/en/login",
      );
    }
  }

  @Delete("google")
  @HttpCode(204)
  async unlinkGoogle(@CurrentUser() user: AuthUser): Promise<void> {
    await this.auth.unlinkGoogle(user.id);
  }
}

function refreshCookie(req: Request): string | undefined {
  const value = (req.cookies as Record<string, unknown> | undefined)?.[REFRESH_COOKIE];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function codeOf(err: HttpException): string | undefined {
  const body = err.getResponse();
  return typeof body === "object" && body && "code" in body
    ? String((body as { code: unknown }).code)
    : undefined;
}

function withQuery(path: string, query: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}${query}`;
}

import { randomUUID } from "node:crypto";
import { HttpStatus, Injectable, Logger, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { type SessionInfo } from "@repo/types";
import { AppConfigService } from "../../config/app-config.service.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import {
  type AccessTokenPayload,
  type RequestMeta,
  type SessionAudience,
  TOKEN_TYPE_FOR,
} from "./auth.types.js";
import { randomToken, sha256 } from "./crypto.js";

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  audience: SessionAudience;
  accessExpiresInSec: number;
  refreshExpiresAt: Date;
}

/**
 * Two tabs can refresh at the same moment; the loser presents a token the
 * winner just rotated. Within this window that's treated as a race (401,
 * no revocation) instead of theft. The client simply retries with the new
 * cookie the winner's response set.
 */
export const ROTATION_GRACE_MS = 15_000;

export class AuthError extends UnauthorizedException {
  constructor(code: string, message: string) {
    super({ code, message, statusCode: HttpStatus.UNAUTHORIZED });
  }
}

/**
 * Sessions = refresh-token families. Access tokens are short-lived JWTs that
 * carry the family id (`sid`) so a revoked session is rejected immediately,
 * not only when its access token expires.
 */
@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
  ) {}

  /** Single clock for the service (tests use vi.useFakeTimers). */
  private now(): Date {
    return new Date();
  }

  /** Starts a new session (login). Admin sessions are a separate audience. */
  async create(
    userId: string,
    meta: RequestMeta,
    audience: SessionAudience = "user",
  ): Promise<IssuedTokens> {
    return this.issue(userId, randomUUID(), meta, this.now(), audience);
  }

  /**
   * Exchanges a refresh token for a new pair. The old token is single-use.
   * Reusing a rotated token (outside the grace window) revokes the whole
   * session: either the user or an attacker has a stolen copy.
   */
  async rotate(
    rawToken: string,
    meta: RequestMeta,
    audience: SessionAudience = "user",
  ): Promise<IssuedTokens & { userId: string }> {
    const token = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(rawToken) },
      include: { user: { select: { isActive: true, deletedAt: true } } },
    });
    const now = this.now();

    // A user refresh token can't mint admin tokens (or the reverse).
    if (!token || token.revokedAt || token.audience !== audience) {
      throw new AuthError("SESSION_INVALID", "Please sign in again");
    }

    if (token.rotatedAt) {
      if (now.getTime() - token.rotatedAt.getTime() <= ROTATION_GRACE_MS) {
        throw new AuthError("REFRESH_RACE", "Token was just refreshed; retry");
      }
      await this.revokeSession(token.userId, token.familyId);
      this.logger.warn(
        { userId: token.userId, sessionId: token.familyId, ip: meta.ip },
        "Refresh token reuse detected; session revoked",
      );
      throw new AuthError(
        "SESSION_REVOKED",
        "Session ended for security reasons. Please sign in again",
      );
    }

    if (token.expiresAt <= now)
      throw new AuthError("SESSION_EXPIRED", "Session expired. Please sign in again");
    if (!token.user.isActive || token.user.deletedAt) {
      await this.revokeSession(token.userId, token.familyId);
      throw new AuthError("ACCOUNT_DISABLED", "This account is disabled");
    }

    // Claim the token atomically: if two requests race, only one wins.
    const claimed = await this.prisma.refreshToken.updateMany({
      where: { id: token.id, rotatedAt: null, revokedAt: null },
      data: { rotatedAt: now },
    });
    if (claimed.count !== 1) throw new AuthError("REFRESH_RACE", "Token was just refreshed; retry");

    const issued = await this.issue(
      token.userId,
      token.familyId,
      meta,
      token.sessionStartedAt,
      audience,
    );
    return { ...issued, userId: token.userId };
  }

  /** Is this session still live? Checked on every authenticated request. */
  async validateAccess(payload: AccessTokenPayload, audience: SessionAudience = "user") {
    if (payload.typ !== TOKEN_TYPE_FOR[audience]) return null;
    const live = await this.prisma.refreshToken.findFirst({
      where: {
        familyId: payload.sid,
        userId: payload.sub,
        audience,
        revokedAt: null,
        expiresAt: { gt: this.now() },
      },
      select: { user: { select: { id: true, userType: true, isActive: true, deletedAt: true } } },
    });
    if (!live || !live.user.isActive || live.user.deletedAt) return null;
    return live.user;
  }

  async revokeSession(userId: string, sessionId: string): Promise<boolean> {
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { userId, familyId: sessionId, revokedAt: null },
      data: { revokedAt: this.now() },
    });
    return count > 0;
  }

  /**
   * Logout everywhere (optionally keeping the current device signed in).
   * Without `audience` it ends both student and admin sessions.
   */
  async revokeAll(
    userId: string,
    exceptSessionId?: string,
    audience?: SessionAudience,
  ): Promise<number> {
    const { count } = await this.prisma.refreshToken.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(audience ? { audience } : {}),
        ...(exceptSessionId ? { familyId: { not: exceptSessionId } } : {}),
      },
      data: { revokedAt: this.now() },
    });
    return count;
  }

  /** Active sessions: the newest unrotated, unrevoked, unexpired token of each family. */
  async list(
    userId: string,
    currentSessionId: string,
    audience: SessionAudience = "user",
  ): Promise<SessionInfo[]> {
    const tokens = await this.prisma.refreshToken.findMany({
      where: { userId, audience, revokedAt: null, rotatedAt: null, expiresAt: { gt: this.now() } },
      orderBy: { createdAt: "desc" },
    });
    return tokens.map((t) => ({
      id: t.familyId,
      userAgent: t.userAgent,
      ip: t.ip,
      createdAt: t.sessionStartedAt.toISOString(),
      lastUsedAt: t.createdAt.toISOString(),
      expiresAt: t.expiresAt.toISOString(),
      current: t.familyId === currentSessionId,
    }));
  }

  private async issue(
    userId: string,
    familyId: string,
    meta: RequestMeta,
    sessionStartedAt: Date,
    audience: SessionAudience,
  ): Promise<IssuedTokens> {
    const refreshToken = randomToken();
    const refreshExpiresAt = new Date(
      this.now().getTime() + this.config.get("REFRESH_TOKEN_TTL_DAYS") * 86_400_000,
    );
    await this.prisma.refreshToken.create({
      data: {
        userId,
        familyId,
        audience,
        tokenHash: sha256(refreshToken),
        expiresAt: refreshExpiresAt,
        ip: meta.ip,
        userAgent: meta.userAgent,
        sessionStartedAt,
      },
    });
    const payload: AccessTokenPayload = {
      sub: userId,
      sid: familyId,
      typ: TOKEN_TYPE_FOR[audience],
    };
    const accessToken = await this.jwt.signAsync(payload);
    return {
      accessToken,
      refreshToken,
      sessionId: familyId,
      audience,
      accessExpiresInSec: this.config.get("JWT_ACCESS_TTL_SEC"),
      refreshExpiresAt,
    };
  }
}

import {
  ConflictException,
  GoneException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
} from "@nestjs/common";
import { describeUserAgent, QR_LOGIN_TTL_SEC, type QrLoginRequestDto } from "@repo/types";
import { Redis } from "ioredis";
import QRCode from "qrcode";
import { randomToken } from "../auth/crypto.js";
import { type RequestMeta } from "../auth/auth.types.js";
import { AuthError, type IssuedTokens, SessionService } from "../auth/session.service.js";
import { AppConfigService } from "../../config/app-config.service.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { REDIS } from "../../redis/redis.module.js";

/** The approval code the desktop swaps for a session. Short: it's used immediately. */
export const EXCHANGE_TTL_SEC = 30;
/** QR codes one IP may request per 10 minutes (an open page uses ~10). */
export const QR_PER_IP_LIMIT = 40;

interface PendingQr {
  socketId: string;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  scanned: boolean;
}

interface ApprovedQr {
  id: string;
  userId: string;
}

const key = {
  pending: (id: string) => `qr:pending:${id}`,
  used: (id: string) => `qr:used:${id}`,
  exchange: (code: string) => `qr:exchange:${code}`,
  rate: (ip: string) => `qr:rate:${ip}`,
};

export type QrNotifier = (
  socketId: string,
  event: "qr:scanned" | "qr:approved" | "qr:rejected",
  payload?: unknown,
) => void;

/**
 * WhatsApp-Web-style login, state kept in Redis:
 *
 * 1. Desktop opens a socket → `issue()` stores a random 256-bit id for 60s
 *    and returns it as a QR (URL to /qr/<id> on the web app).
 * 2. Phone (signed in) opens that URL → `describe()` shows the desktop's
 *    browser/OS/IP and tells the desktop it was scanned.
 * 3. Phone approves → `approve()` claims the id once (SET NX), and sends the
 *    desktop's socket a one-time exchange code (30s).
 * 4. Desktop POSTs id + code → `exchange()` (GETDEL) creates a brand-new
 *    session for the desktop, with the desktop's own IP/UA, and sets its
 *    cookies on that HTTP response. The phone's session is never shared.
 */
@Injectable()
export class QrLoginService {
  private notifier: QrNotifier = () => undefined;

  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  /** The gateway registers how to reach a desktop socket. */
  setNotifier(fn: QrNotifier): void {
    this.notifier = fn;
  }

  /** Per-IP limit on new codes. Returns false when exceeded. */
  async allow(ip: string | null): Promise<boolean> {
    const k = key.rate(ip ?? "unknown");
    const n = await this.redis.incr(k);
    if (n === 1) await this.redis.expire(k, 600);
    return n <= QR_PER_IP_LIMIT;
  }

  async issue(
    socketId: string,
    meta: RequestMeta,
    previousId?: string,
  ): Promise<{ id: string; svg: string; expiresAt: string }> {
    if (previousId) await this.redis.del(key.pending(previousId));
    const id = randomToken();
    const now = Date.now();
    const expiresAt = new Date(now + QR_LOGIN_TTL_SEC * 1000).toISOString();
    const data: PendingQr = {
      socketId,
      ip: meta.ip,
      userAgent: meta.userAgent,
      createdAt: new Date(now).toISOString(),
      expiresAt,
      scanned: false,
    };
    await this.redis.set(key.pending(id), JSON.stringify(data), "EX", QR_LOGIN_TTL_SEC);
    const svg = await QRCode.toString(this.approveUrl(id), {
      type: "svg",
      margin: 1,
      errorCorrectionLevel: "M",
    });
    return { id, svg, expiresAt };
  }

  /** Unprefixed so the web app picks the phone user's language. */
  approveUrl(id: string): string {
    return `${this.config.get("WEB_URL")}/qr/${id}`;
  }

  async discard(id: string): Promise<void> {
    await this.redis.del(key.pending(id));
  }

  private async pending(id: string): Promise<PendingQr> {
    const raw = await this.redis.get(key.pending(id));
    if (!raw) {
      throw new GoneException({
        code: "QR_EXPIRED",
        message: "This QR code has expired. Refresh the page on your computer and scan again.",
      });
    }
    return JSON.parse(raw) as PendingQr;
  }

  /** Phone opened the link: show what's asking to sign in. */
  async describe(id: string): Promise<QrLoginRequestDto> {
    const qr = await this.pending(id);
    if (!qr.scanned) {
      await this.redis.set(key.pending(id), JSON.stringify({ ...qr, scanned: true }), "KEEPTTL");
      this.notifier(qr.socketId, "qr:scanned");
    }
    const { browser, os } = describeUserAgent(qr.userAgent);
    return { id, browser, os, ip: qr.ip, requestedAt: qr.createdAt, expiresAt: qr.expiresAt };
  }

  /** Single use: the first approve/reject wins; the id is gone afterwards. */
  private async claim(id: string): Promise<PendingQr> {
    const qr = await this.pending(id);
    const won = await this.redis.set(key.used(id), "1", "EX", 300, "NX");
    if (won !== "OK") {
      throw new ConflictException({
        code: "QR_ALREADY_USED",
        message: "This QR code was already used",
      });
    }
    await this.redis.del(key.pending(id));
    return qr;
  }

  async approve(id: string, userId: string): Promise<void> {
    const qr = await this.claim(id);
    const code = randomToken();
    const data: ApprovedQr = { id, userId };
    await this.redis.set(key.exchange(code), JSON.stringify(data), "EX", EXCHANGE_TTL_SEC);
    this.notifier(qr.socketId, "qr:approved", { id, code });
  }

  async reject(id: string): Promise<void> {
    const qr = await this.claim(id);
    this.notifier(qr.socketId, "qr:rejected");
  }

  /** Desktop swaps the code for its own session. */
  async exchange(
    id: string,
    code: string,
    meta: RequestMeta,
  ): Promise<{ userId: string; tokens: IssuedTokens }> {
    const raw = await this.redis.getdel(key.exchange(code));
    const data = raw ? (JSON.parse(raw) as ApprovedQr) : null;
    if (!data || data.id !== id) {
      throw new AuthError("QR_INVALID", "This sign-in request is no longer valid");
    }
    const user = await this.prisma.user.findFirst({
      where: { id: data.userId, deletedAt: null },
      select: { isActive: true },
    });
    if (!user?.isActive) {
      throw new HttpException(
        { code: "ACCOUNT_DISABLED", message: "This account is disabled" },
        HttpStatus.FORBIDDEN,
      );
    }
    const tokens = await this.sessions.create(data.userId, meta);
    await this.prisma.user.update({
      where: { id: data.userId },
      data: { lastLoginAt: new Date() },
    });
    return { userId: data.userId, tokens };
  }
}

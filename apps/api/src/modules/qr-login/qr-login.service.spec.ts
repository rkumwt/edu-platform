import { ConflictException, GoneException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { type AppConfigService } from "../../config/app-config.service.js";
import { type PrismaService } from "../../prisma/prisma.service.js";
import { type SessionService } from "../auth/session.service.js";
import { QR_PER_IP_LIMIT, QrLoginService } from "./qr-login.service.js";

/** Just enough of ioredis for the service (TTLs are ignored). */
class FakeRedis {
  store = new Map<string, string>();
  async get(k: string) {
    return this.store.get(k) ?? null;
  }
  async set(k: string, v: string, ...args: (string | number)[]) {
    if (args.includes("NX") && this.store.has(k)) return null;
    this.store.set(k, v);
    return "OK";
  }
  async del(...keys: string[]) {
    keys.forEach((k) => this.store.delete(k));
    return keys.length;
  }
  async getdel(k: string) {
    const v = this.store.get(k) ?? null;
    this.store.delete(k);
    return v;
  }
  async incr(k: string) {
    const n = Number(this.store.get(k) ?? 0) + 1;
    this.store.set(k, String(n));
    return n;
  }
  async expire() {
    return 1;
  }
}

function setup() {
  const redis = new FakeRedis();
  const sessions = { create: vi.fn().mockResolvedValue({ accessToken: "a" }) };
  const prisma = {
    user: {
      findFirst: vi.fn().mockResolvedValue({ isActive: true }),
      update: vi.fn().mockResolvedValue({}),
    },
  };
  const config = { get: () => "https://web.example" };
  const service = new QrLoginService(
    redis as never,
    sessions as unknown as SessionService,
    prisma as unknown as PrismaService,
    config as unknown as AppConfigService,
  );
  const notify = vi.fn();
  service.setNotifier(notify);
  return { service, redis, sessions, prisma, notify };
}

const desktop = { ip: "203.0.113.5", userAgent: "Mozilla/5.0 (Macintosh) Version/18 Safari/605" };

describe("QrLoginService", () => {
  it("encodes an unprefixed web URL in the QR", async () => {
    const { service } = setup();
    const qr = await service.issue("sock1", desktop);
    expect(service.approveUrl(qr.id)).toBe(`https://web.example/qr/${qr.id}`);
    expect(qr.svg).toContain("<svg");
  });

  it("describes the desktop and notifies it once when scanned", async () => {
    const { service, notify } = setup();
    const qr = await service.issue("sock1", desktop);
    const info = await service.describe(qr.id);
    expect(info).toMatchObject({ browser: "Safari", os: "macOS", ip: "203.0.113.5" });
    await service.describe(qr.id);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith("sock1", "qr:scanned");
  });

  it("approves once, then the desktop exchanges the code once", async () => {
    const { service, notify, sessions } = setup();
    const qr = await service.issue("sock1", desktop);
    await service.approve(qr.id, "user-1");
    const [, event, payload] = notify.mock.calls.at(-1)!;
    expect(event).toBe("qr:approved");
    const { code } = payload as { code: string };

    await expect(service.approve(qr.id, "user-2")).rejects.toBeInstanceOf(GoneException);
    await expect(service.exchange("wrong-id", code, desktop)).rejects.toThrow();
    // A mismatched id burns the code (GETDEL): no second chance.
    await expect(service.exchange(qr.id, code, desktop)).rejects.toThrow();
    expect(sessions.create).not.toHaveBeenCalled();
  });

  it("creates the desktop session with the desktop's own request info", async () => {
    const { service, notify, sessions } = setup();
    const qr = await service.issue("sock1", desktop);
    await service.approve(qr.id, "user-1");
    const { code } = notify.mock.calls.at(-1)![2] as { code: string };
    const exchangeMeta = { ip: "198.51.100.7", userAgent: "desktop-ua" };
    const r = await service.exchange(qr.id, code, exchangeMeta);
    expect(r.userId).toBe("user-1");
    expect(sessions.create).toHaveBeenCalledWith("user-1", exchangeMeta);
  });

  it("refuses a second decision even if the pending entry is restored", async () => {
    const { service, redis } = setup();
    const qr = await service.issue("sock1", desktop);
    const pending = await redis.get(`qr:pending:${qr.id}`);
    await service.reject(qr.id);
    await redis.set(`qr:pending:${qr.id}`, pending!);
    await expect(service.approve(qr.id, "user-1")).rejects.toBeInstanceOf(ConflictException);
  });

  it("refuses disabled accounts at exchange time", async () => {
    const { service, notify, prisma } = setup();
    const qr = await service.issue("sock1", desktop);
    await service.approve(qr.id, "user-1");
    const { code } = notify.mock.calls.at(-1)![2] as { code: string };
    prisma.user.findFirst.mockResolvedValueOnce({ isActive: false });
    await expect(service.exchange(qr.id, code, desktop)).rejects.toThrow(/disabled/);
  });

  it("limits codes per IP", async () => {
    const { service } = setup();
    for (let i = 0; i < QR_PER_IP_LIMIT; i++) expect(await service.allow("1.2.3.4")).toBe(true);
    expect(await service.allow("1.2.3.4")).toBe(false);
    expect(await service.allow("5.6.7.8")).toBe(true);
  });
});

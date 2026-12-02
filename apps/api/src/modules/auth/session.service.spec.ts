import { type JwtService } from "@nestjs/jwt";
import { type AppConfigService } from "../../config/app-config.service.js";
import { type PrismaService } from "../../prisma/prisma.service.js";
import { sha256 } from "./crypto.js";
import { ROTATION_GRACE_MS, SessionService } from "./session.service.js";

const NOW = new Date("2026-12-01T10:00:00Z");
const meta = { ip: "1.2.3.4", userAgent: "test" };

function setup(token: Record<string, unknown> | null) {
  const refreshToken = {
    findUnique: vi.fn().mockResolvedValue(token),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    create: vi.fn().mockResolvedValue({}),
  };
  const prisma = { refreshToken } as unknown as PrismaService;
  const jwt = { signAsync: vi.fn().mockResolvedValue("access.jwt") } as unknown as JwtService;
  const config = {
    get: (k: string) => ({ REFRESH_TOKEN_TTL_DAYS: 30, JWT_ACCESS_TTL_SEC: 900 })[k],
  } as unknown as AppConfigService;
  return { service: new SessionService(prisma, jwt, config), refreshToken };
}

const live = (over: Record<string, unknown> = {}) => ({
  id: "t1",
  userId: "u1",
  familyId: "f1",
  revokedAt: null,
  rotatedAt: null,
  expiresAt: new Date(NOW.getTime() + 86_400_000),
  sessionStartedAt: new Date(NOW.getTime() - 3_600_000),
  audience: "user",
  user: { isActive: true, deletedAt: null },
  ...over,
});

const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => "ok",
    (e: { response?: { code?: string } }) => e.response?.code,
  );

describe("SessionService.rotate", () => {
  beforeEach(() => vi.useFakeTimers({ now: NOW }));
  afterEach(() => vi.useRealTimers());

  it("rotates a live token into the same session", async () => {
    const { service, refreshToken } = setup(live());
    const out = await service.rotate("raw", meta);
    expect(refreshToken.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tokenHash: sha256("raw") } }),
    );
    expect(out).toMatchObject({ userId: "u1", sessionId: "f1", accessToken: "access.jwt" });
    expect(out.refreshToken).not.toBe("raw");
    // New token keeps the family and original session start.
    expect(refreshToken.create.mock.calls[0]![0].data).toMatchObject({
      familyId: "f1",
      sessionStartedAt: live().sessionStartedAt,
    });
  });

  it("refuses to rotate a token from the other audience", async () => {
    expect(await codeOf(setup(live({ audience: "admin" })).service.rotate("x", meta))).toBe(
      "SESSION_INVALID",
    );
    expect(await codeOf(setup(live()).service.rotate("x", meta, "admin"))).toBe("SESSION_INVALID");
  });

  it("rejects unknown, revoked and expired tokens", async () => {
    expect(await codeOf(setup(null).service.rotate("x", meta))).toBe("SESSION_INVALID");
    expect(await codeOf(setup(live({ revokedAt: NOW })).service.rotate("x", meta))).toBe(
      "SESSION_INVALID",
    );
    expect(
      await codeOf(
        setup(live({ expiresAt: new Date(NOW.getTime() - 1) })).service.rotate("x", meta),
      ),
    ).toBe("SESSION_EXPIRED");
  });

  it("treats a just-rotated token as a race, without revoking", async () => {
    const { service, refreshToken } = setup(
      live({ rotatedAt: new Date(NOW.getTime() - ROTATION_GRACE_MS + 1000) }),
    );
    expect(await codeOf(service.rotate("x", meta))).toBe("REFRESH_RACE");
    expect(refreshToken.updateMany).not.toHaveBeenCalled();
  });

  it("revokes the whole session when an old rotated token is replayed", async () => {
    const { service, refreshToken } = setup(
      live({ rotatedAt: new Date(NOW.getTime() - ROTATION_GRACE_MS - 1000) }),
    );
    expect(await codeOf(service.rotate("x", meta))).toBe("SESSION_REVOKED");
    expect(refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", familyId: "f1", revokedAt: null },
      data: { revokedAt: NOW },
    });
    expect(refreshToken.create).not.toHaveBeenCalled();
  });

  it("revokes and refuses when the user was disabled or deleted", async () => {
    for (const user of [
      { isActive: false, deletedAt: null },
      { isActive: true, deletedAt: NOW },
    ]) {
      const { service, refreshToken } = setup(live({ user }));
      expect(await codeOf(service.rotate("x", meta))).toBe("ACCOUNT_DISABLED");
      expect(refreshToken.create).not.toHaveBeenCalled();
    }
  });

  it("lets only one of two concurrent rotations win", async () => {
    const { service, refreshToken } = setup(live());
    refreshToken.updateMany.mockResolvedValueOnce({ count: 0 }); // the other request claimed it
    expect(await codeOf(service.rotate("x", meta))).toBe("REFRESH_RACE");
    expect(refreshToken.create).not.toHaveBeenCalled();
  });
});

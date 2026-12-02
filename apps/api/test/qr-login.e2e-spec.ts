import { type AddressInfo } from "node:net";
import { type INestApplication } from "@nestjs/common";
import { type QrClientEvents, type QrServerEvents } from "@repo/types";
import { type Redis } from "ioredis";
import { io, type Socket } from "socket.io-client";
import request from "supertest";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { QR_PER_IP_LIMIT } from "../src/modules/qr-login/qr-login.service.js";
import { SOCKET_IO_PATH } from "../src/modules/qr-login/socket-io.adapter.js";
import { REDIS } from "../src/redis/redis.module.js";
import { createTestApp } from "./create-app.js";
import { cookieValue, resetDatabase, uniqueEmail } from "./helpers.js";

type Desktop = Socket<QrServerEvents, QrClientEvents>;
const DESKTOP_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";

describe("QR login (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let redis: Redis;
  let url: string;
  const sockets: Desktop[] = [];
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    await app.listen(0, "127.0.0.1");
    url = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
    prisma = app.get(PrismaService);
    redis = app.get(REDIS);
    await resetDatabase(app);
    const stale = await redis.keys("qr:*");
    if (stale.length) await redis.del(...stale);
  });
  afterAll(async () => {
    for (const s of sockets) s.disconnect();
    await app.close();
  });

  function desktop(): Desktop {
    const s: Desktop = io(`${url}/qr-login`, {
      path: SOCKET_IO_PATH,
      transports: ["websocket"],
      extraHeaders: { "user-agent": DESKTOP_UA },
      forceNew: true,
    });
    sockets.push(s);
    return s;
  }

  function next<E extends keyof QrServerEvents>(
    s: Desktop,
    event: E,
  ): Promise<Parameters<QrServerEvents[E]>[0]> {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`no ${event}`)), 10_000);
      s.once(event, ((p: Parameters<QrServerEvents[E]>[0]) => {
        clearTimeout(t);
        resolve(p);
      }) as never);
    });
  }

  async function phone() {
    const agent = request.agent(app.getHttpServer());
    const res = await agent
      .post("/api/v1/auth/register")
      .set("user-agent", "Mozilla/5.0 (Linux; Android 15) Chrome/140.0 Mobile Safari/537.36")
      .send({ email: uniqueEmail("qr"), password: "student pass 1", fullName: "QR Student" })
      .expect(201);
    return { agent, userId: res.body.data.id as string };
  }

  it("signs a desktop in after the phone approves, with its own single-use session", async () => {
    const d = desktop();
    const code = await next(d, "qr:code");
    expect(code.id).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(code.svg).toContain("<svg");
    expect(new Date(code.expiresAt).getTime()).toBeGreaterThan(Date.now() + 50_000);

    const p = await phone();
    // Anonymous users can't see or approve requests
    await http().get(`/api/v1/auth/qr/${code.id}`).expect(401);
    await http().post(`/api/v1/auth/qr/${code.id}/approve`).expect(401);

    const scanned = next(d, "qr:scanned");
    const info = await p.agent.get(`/api/v1/auth/qr/${code.id}`).expect(200);
    expect(info.body.data).toMatchObject({ id: code.id, browser: "Chrome", os: "Windows" });
    expect(info.body.data.ip).toEqual(expect.any(String));
    await scanned;

    const approved = next(d, "qr:approved");
    await p.agent.post(`/api/v1/auth/qr/${code.id}/approve`).expect(200);
    const { code: exchangeCode } = await approved;
    // Single use: the QR can't be approved twice
    await p.agent.post(`/api/v1/auth/qr/${code.id}/approve`).expect(410);

    // Wrong code doesn't consume the real one
    await http()
      .post("/api/v1/auth/qr/exchange")
      .send({ id: code.id, code: "x".repeat(43) })
      .expect(401);

    const res = await http()
      .post("/api/v1/auth/qr/exchange")
      .set("user-agent", DESKTOP_UA)
      .send({ id: code.id, code: exchangeCode })
      .expect(200);
    expect(res.body.data.id).toBe(p.userId);
    const access = cookieValue(res.headers["set-cookie"], "access_token");
    expect(access).toBeTruthy();
    await http()
      .get("/api/v1/me")
      .set("Cookie", `access_token=${access}`)
      .expect(200)
      .expect((r) => expect(r.body.data.id).toBe(p.userId));

    // The code is spent
    await http()
      .post("/api/v1/auth/qr/exchange")
      .send({ id: code.id, code: exchangeCode })
      .expect(401);

    // Phone and desktop are separate sessions; the desktop's carries its own UA
    const sessions = await prisma.refreshToken.findMany({
      where: { userId: p.userId, revokedAt: null },
      distinct: ["familyId"],
    });
    expect(sessions).toHaveLength(2);
    expect(sessions.map((s) => s.userAgent)).toContain(DESKTOP_UA);
  });

  it("tells the desktop when the phone rejects, and expires unknown codes", async () => {
    const d = desktop();
    const code = await next(d, "qr:code");
    const p = await phone();
    const rejected = next(d, "qr:rejected");
    await p.agent.post(`/api/v1/auth/qr/${code.id}/reject`).expect(200);
    await rejected;
    await p.agent.get(`/api/v1/auth/qr/${code.id}`).expect(410);
    await p.agent.get("/api/v1/auth/qr/not-a-real-id").expect(404);
  });

  it("issues a fresh code on request and discards the old one", async () => {
    const d = desktop();
    const first = await next(d, "qr:code");
    // Requests faster than the minimum refresh interval are ignored
    await new Promise((r) => setTimeout(r, 5_100));
    const second = next(d, "qr:code");
    d.emit("qr:new");
    const fresh = await second;
    expect(fresh.id).not.toBe(first.id);
    const p = await phone();
    await p.agent.get(`/api/v1/auth/qr/${first.id}`).expect(410);
    await p.agent.get(`/api/v1/auth/qr/${fresh.id}`).expect(200);
  }, 20_000);

  it("rate-limits codes per IP", async () => {
    const [rateKey] = await redis.keys("qr:rate:*");
    expect(rateKey).toBeTruthy();
    await redis.set(rateKey!, String(QR_PER_IP_LIMIT), "EX", 600);
    const d = desktop();
    expect(await next(d, "qr:error")).toEqual({ code: "RATE_LIMITED" });
    await redis.del(rateKey!);
  });
});

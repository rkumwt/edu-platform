import { createECDH, randomBytes } from "node:crypto";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import { type AddressInfo } from "node:net";
import { type INestApplication } from "@nestjs/common";
import request from "supertest";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { acceptInvite, bootstrapSuperAdmin, inviteAs, type TestAdmin } from "./admin-helpers.js";
import { createTestApp } from "./create-app.js";
import { resetDatabase, uniqueEmail } from "./helpers.js";

interface Received {
  path: string;
  headers: IncomingHttpHeaders;
  body: Buffer;
}

/**
 * Stands in for a browser vendor's push service (FCM, Mozilla…): records
 * what the API POSTs. Paths ending in /gone answer 410 like an expired
 * subscription does.
 */
async function startPushService() {
  const received: Received[] = [];
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      received.push({ path: req.url ?? "", headers: req.headers, body: Buffer.concat(chunks) });
      res.statusCode = req.url?.endsWith("/gone") ? 410 : 201;
      res.end();
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { server, received, base };
}

/** Keys like a real browser makes: P-256 public key + 16-byte auth secret. */
function browserKeys() {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return {
    p256dh: ecdh.getPublicKey().toString("base64url"),
    auth: randomBytes(16).toString("base64url"),
  };
}

async function waitFor<T>(fn: () => T | undefined, timeoutMs = 10_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const v = fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("Timed out");
}

describe("Push notifications (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let root: TestAdmin;
  let push: Awaited<ReturnType<typeof startPushService>>;
  let examId: string;
  let otherExamId: string;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await resetDatabase(app);
    root = await bootstrapSuperAdmin(app);
    push = await startPushService();
    const exams = await prisma.exam.findMany({ orderBy: { slug: "asc" }, take: 2 });
    examId = exams[0]!.id;
    otherExamId = exams[1]!.id;
  });
  afterAll(async () => {
    await app.close();
    push.server.close();
  });

  /** A student targeting `exam`, subscribed from one "browser" at /push/<tag>. */
  async function subscribedStudent(tag: string, exam = examId) {
    const agent = request.agent(app.getHttpServer());
    const res = await agent
      .post("/api/v1/auth/register")
      .send({ email: uniqueEmail(tag), password: "student pass 1", fullName: `Student ${tag}` })
      .expect(201);
    const userId: string = res.body.data.id;
    await prisma.userTargetExam.create({ data: { userId, examId: exam } });
    const endpoint = `${push.base}/push/${tag}`;
    await agent
      .post("/api/v1/me/push/subscriptions")
      .send({ endpoint, keys: browserKeys() })
      .expect(201);
    return { agent, userId, endpoint };
  }

  const to = (tag: string) => push.received.filter((r) => r.path === `/push/${tag}`);

  it("publishes the VAPID key and manages subscriptions and preferences", async () => {
    const status = await http().get("/api/v1/public/push/status").expect(200);
    expect(status.body.data).toEqual({ enabled: true, publicKey: process.env.VAPID_PUBLIC_KEY });

    const s = await subscribedStudent("prefs");
    // Bad payloads and anonymous calls are rejected
    await s.agent
      .post("/api/v1/me/push/subscriptions")
      .send({ endpoint: "javascript:alert(1)", keys: browserKeys() })
      .expect(400);
    await http().post("/api/v1/me/push/subscriptions").send({}).expect(401);

    // Re-subscribing the same browser doesn't duplicate it
    await s.agent
      .post("/api/v1/me/push/subscriptions")
      .send({ endpoint: s.endpoint, keys: browserKeys() })
      .expect(201);
    const prefs = await s.agent.get("/api/v1/me/notifications/preferences").expect(200);
    expect(prefs.body.data).toEqual({
      announcements: true,
      testReminders: true,
      planExpiry: true,
      pointsExpiry: true,
      devices: 1,
    });

    const updated = await s.agent
      .put("/api/v1/me/notifications/preferences")
      .send({ announcements: false, testReminders: true, planExpiry: false, pointsExpiry: true })
      .expect(200);
    expect(updated.body.data).toMatchObject({ announcements: false, planExpiry: false });

    const after = await s.agent
      .post("/api/v1/me/push/unsubscribe")
      .send({ endpoint: s.endpoint })
      .expect(200);
    expect(after.body.data.devices).toBe(0);
  });

  it("delivers an encrypted, VAPID-signed test notification", async () => {
    const s = await subscribedStudent("selftest");
    await s.agent.post("/api/v1/me/push/test").expect(202);
    const [msg] = await waitFor(() => (to("selftest").length ? to("selftest") : undefined));
    expect(msg!.headers["content-encoding"]).toBe("aes128gcm");
    expect(msg!.headers.authorization).toMatch(/^vapid t=.+, k=.+$/);
    expect(Number(msg!.headers.ttl)).toBeGreaterThan(0);
    // The payload is encrypted for the browser: the title isn't readable in transit.
    expect(msg!.body.length).toBeGreaterThan(0);
    expect(msg!.body.toString("utf8")).not.toContain("Notifications are on");
    const sub = await prisma.pushSubscription.findUniqueOrThrow({
      where: { endpoint: s.endpoint },
    });
    expect(sub.lastSuccessAt).not.toBeNull();
  });

  it("drops subscriptions the push service reports as gone (410)", async () => {
    const agent = request.agent(app.getHttpServer());
    await agent
      .post("/api/v1/auth/register")
      .send({ email: uniqueEmail("gone"), password: "student pass 1", fullName: "Gone Student" })
      .expect(201);
    const endpoint = `${push.base}/push/x/gone`;
    await agent.post("/api/v1/me/push/subscriptions").send({ endpoint, keys: browserKeys() });
    await agent.post("/api/v1/me/push/test").expect(202);
    await expect
      .poll(() => prisma.pushSubscription.count({ where: { endpoint } }), { timeout: 10_000 })
      .toBe(0);
  });

  it("lets permitted admins broadcast to an exam's students, honouring preferences", async () => {
    const a = await subscribedStudent("bc-a");
    const optedOut = await subscribedStudent("bc-optout");
    await optedOut.agent
      .put("/api/v1/me/notifications/preferences")
      .send({ announcements: false, testReminders: true, planExpiry: true, pointsExpiry: true })
      .expect(200);
    await subscribedStudent("bc-other", otherExamId);

    const body = {
      title: "New mock test",
      body: "Full-length mock #3 is live",
      url: "/en/tests",
      audience: "exam",
      examId,
    };

    // Support has no notifications.send
    const support = await acceptInvite(
      app,
      await inviteAs(root, uniqueEmail("sup"), "Support", app),
    );
    await support.agent.post("/api/v1/admin/notifications").send(body).expect(403);

    // Exam-scoped admins can't message everyone or other exams
    const scoped = await acceptInvite(
      app,
      await inviteAs(root, uniqueEmail("scoped"), "Admin", app, [otherExamId]),
    );
    await scoped.agent
      .post("/api/v1/admin/notifications")
      .send({ ...body, audience: "all", examId: undefined })
      .expect(403);
    await scoped.agent.post("/api/v1/admin/notifications").send(body).expect(403);

    // Off-site links are refused
    await root.agent
      .post("/api/v1/admin/notifications")
      .send({ ...body, url: "https://evil.example" })
      .expect(400);

    const reach = await root.agent
      .get(`/api/v1/admin/notifications/reach?audience=exam&examId=${examId}`)
      .expect(200);
    expect(reach.body.data.enabled).toBe(true);

    const sent = await root.agent.post("/api/v1/admin/notifications").send(body).expect(202);
    const id: string = sent.body.data.id;

    await expect
      .poll(
        async () =>
          (await prisma.notificationBroadcast.findUniqueOrThrow({ where: { id } })).status,
        { timeout: 15_000 },
      )
      .toBe("sent");
    expect(to("bc-a")).toHaveLength(1);
    expect(to("bc-optout")).toHaveLength(0);
    expect(to("bc-other")).toHaveLength(0);

    const list = await root.agent.get("/api/v1/admin/notifications").expect(200);
    expect(list.body.data[0]).toMatchObject({
      id,
      title: "New mock test",
      exam: { id: examId },
      status: "sent",
    });
    expect(list.body.data[0].delivered).toBeGreaterThanOrEqual(1);
    expect(a.userId).toBeTruthy();

    const audit = await prisma.auditLog.findFirst({
      where: { action: "notification.send", entityId: id },
    });
    expect(audit).not.toBeNull();
  });

  it("sends each scheduled reminder once (test opening, plan expiry, points expiry)", async () => {
    const s = await subscribedStudent("remind");
    const hour = 3_600_000;
    const test = await prisma.test.create({
      data: {
        examId,
        title: "Reminder mock test",
        durationMin: 60,
        status: "published",
        publishedAt: new Date(),
        availableFrom: new Date(Date.now() + 2 * hour),
      },
    });
    const plan = await prisma.plan.findFirstOrThrow();
    await prisma.subscription.create({
      data: {
        userId: s.userId,
        planId: plan.id,
        startsAt: new Date(Date.now() - 28 * 24 * hour),
        endsAt: new Date(Date.now() + 48 * hour),
        source: "manual",
      },
    });
    await prisma.pointTransaction.create({
      data: {
        userId: s.userId,
        points: 50,
        remaining: 50,
        type: "earn",
        source: "referral",
        expiresAt: new Date(Date.now() + 3 * 24 * hour),
      },
    });

    await root.agent.post("/api/v1/admin/notifications/reminders/run").expect(202);
    await waitFor(() => (to("remind").length >= 3 ? true : undefined), 15_000);
    const logs = await prisma.reminderLog.findMany({ where: { userId: s.userId } });
    expect(logs.map((l) => l.kind).sort()).toEqual([
      "plan_expiry",
      "points_expiry",
      "test_opening",
    ]);
    expect(logs.find((l) => l.kind === "test_opening")?.referenceId).toBe(test.id);

    // Running again sends nothing new
    await root.agent.post("/api/v1/admin/notifications/reminders/run").expect(202);
    await new Promise((r) => setTimeout(r, 1500));
    expect(to("remind")).toHaveLength(3);
  });
});

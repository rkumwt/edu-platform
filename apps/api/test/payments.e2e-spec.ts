import { type INestApplication } from "@nestjs/common";
import request from "supertest";
import { MockGateway } from "../src/modules/payments/gateway/mock.gateway.js";
import { PAYMENT_GATEWAY } from "../src/modules/payments/gateway/payment-gateway.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { acceptInvite, bootstrapSuperAdmin, inviteAs, type TestAdmin } from "./admin-helpers.js";
import { createTestApp } from "./create-app.js";
import { resetDatabase, uniqueEmail } from "./helpers.js";

type Agent = ReturnType<typeof request.agent>;
const MAILPIT = "http://localhost:8025/api/v1";

async function waitFor<T>(fn: () => Promise<T | null | undefined | false>, ms = 5000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error("Timed out waiting");
    await new Promise((r) => setTimeout(r, 100));
  }
}

describe("Payments & subscriptions (e2e, mock gateway)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let gateway: MockGateway;
  let root: TestAdmin;
  let planId: string;
  let premiumTestId: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    gateway = app.get(PAYMENT_GATEWAY);
    await resetDatabase(app);
    root = await bootstrapSuperAdmin(app);
    const exam = await prisma.exam.findUniqueOrThrow({ where: { slug: "rpsc-programmer" } });
    planId = (
      await root.agent
        .post("/api/v1/admin/commerce/plans")
        .send({
          examId: exam.id,
          name: "Programmer 30 days",
          nameHi: "प्रोग्रामर 30 दिन",
          slug: "programmer-30",
          pricePaise: 19900,
          durationDays: 30,
        })
        .expect(201)
    ).body.data.id;
    premiumTestId = (
      await prisma.test.findFirstOrThrow({ where: { title: "Premium Mock Test 1" } })
    ).id; // demo seed
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  async function verifiedStudent(
    email = uniqueEmail("buyer"),
  ): Promise<{ a: Agent; userId: string; email: string }> {
    const a = request.agent(app.getHttpServer());
    const res = await a
      .post("/api/v1/auth/register")
      .send({ email, password: "student pass 1", fullName: "Paying Student" })
      .expect(201);
    await prisma.user.update({
      where: { id: res.body.data.id },
      data: { emailVerifiedAt: new Date() },
    });
    return { a, userId: res.body.data.id, email };
  }

  /** Full purchase: order → mock checkout popup → verify. Waits for the (async) webhook too. */
  async function buy(a: Agent, plan = planId) {
    const order = (await a.post("/api/v1/orders").send({ planId: plan }).expect(201)).body.data;
    const paid = (
      await a
        .post("/api/v1/payments/mock/checkout")
        .send({ orderId: order.orderId, outcome: "captured" })
        .expect(200)
    ).body.data;
    const verified = (await a.post(`/api/v1/orders/${order.orderId}/verify`).send(paid).expect(200))
      .body.data;
    await waitFor(() =>
      prisma.paymentEvent.findFirst({
        where: {
          type: "payment.captured",
          processedAt: { not: null },
          payload: { path: ["payment", "id"], equals: paid.paymentId },
        },
      }),
    );
    return { order, paid, verified };
  }

  it("requires a verified email to buy", async () => {
    const a = request.agent(app.getHttpServer());
    await a
      .post("/api/v1/auth/register")
      .send({
        email: uniqueEmail("unverified"),
        password: "student pass 1",
        fullName: "Unverified",
      })
      .expect(201);
    expect((await a.post("/api/v1/orders").send({ planId }).expect(403)).body.error.code).toBe(
      "EMAIL_NOT_VERIFIED",
    );
  });

  it("buying unlocks premium content, issues a receipt and emails it", async () => {
    const { a, userId, email } = await verifiedStudent();
    expect(
      (await a.post(`/api/v1/tests/${premiumTestId}/attempts`).expect(403)).body.error.code,
    ).toBe("SUBSCRIPTION_REQUIRED");

    const { order, verified } = await buy(a);
    // Price came from the plan, not the client.
    expect(order).toMatchObject({
      gateway: "mock",
      amountPaise: 19900,
      currency: "INR",
      keyId: null,
    });
    expect(verified.status).toBe("paid");

    const orders = (await a.get("/api/v1/me/orders").expect(200)).body.data;
    expect(orders[0]).toMatchObject({
      status: "paid",
      amountPaise: 19900,
      receiptNo: expect.stringMatching(/^RCPT-\d{6}$/),
    });
    const subs = (await a.get("/api/v1/me/subscriptions").expect(200)).body.data;
    expect(subs).toHaveLength(1);
    expect(subs[0]).toMatchObject({ active: true, source: "purchase" });
    const days =
      (new Date(subs[0].endsAt).getTime() - new Date(subs[0].startsAt).getTime()) / 86_400_000;
    expect(days).toBe(30);

    await a.post(`/api/v1/tests/${premiumTestId}/attempts`).expect(200);

    const pdf = await a
      .get(`/api/v1/me/orders/${order.orderId}/receipt.pdf`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe("%PDF-");
    const other = await verifiedStudent();
    await other.a.get(`/api/v1/me/orders/${order.orderId}/receipt.pdf`).expect(404);

    const mail = await waitFor(async () => {
      const { messages } = (await (
        await fetch(
          `${MAILPIT}/search?query=${encodeURIComponent(`to:"${email}" subject:"Payment received"`)}`,
        )
      ).json()) as {
        messages: { ID: string; Attachments: number }[];
      };
      return messages[0];
    });
    expect(mail.Attachments).toBe(1);
    expect(await prisma.subscription.count({ where: { userId } })).toBe(1);
  });

  it("is idempotent: verify + webhook + a replayed webhook apply the payment once", async () => {
    const { a, userId } = await verifiedStudent();
    const { paid, order } = await buy(a);
    // The gateway retries a webhook we already processed:
    const hook = gateway.webhook({ event: "payment.captured", payment: { id: paid.paymentId } });
    const replay = await http()
      .post("/api/v1/payments/webhooks/mock")
      .set("content-type", "application/json")
      .set("x-mock-signature", hook.signature)
      .set("x-mock-event-id", "evt-replay-1")
      .send(hook.raw.toString())
      .expect(200);
    expect(replay.body).toEqual({ ok: true });
    const again = await http()
      .post("/api/v1/payments/webhooks/mock")
      .set("content-type", "application/json")
      .set("x-mock-signature", hook.signature)
      .set("x-mock-event-id", "evt-replay-1")
      .send(hook.raw.toString())
      .expect(200);
    expect(again.body).toEqual({ ok: true, duplicate: true });
    // And the student re-submits verify:
    expect(
      (await a.post(`/api/v1/orders/${order.orderId}/verify`).send(paid).expect(200)).body.data
        .status,
    ).toBe("paid");

    expect(await prisma.subscription.count({ where: { userId } })).toBe(1);
    expect(await prisma.payment.count({ where: { gatewayPaymentId: paid.paymentId } })).toBe(1);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.orderId } })).status).toBe(
      "paid",
    );
  });

  it("rejects forged signatures and mismatched amounts", async () => {
    const { a } = await verifiedStudent();
    const order = (await a.post("/api/v1/orders").send({ planId }).expect(201)).body.data;
    const paid = gateway.pay(order.gatewayOrderId, 19900, "captured");
    expect(
      (
        await a
          .post(`/api/v1/orders/${order.orderId}/verify`)
          .send({ paymentId: paid.paymentId, signature: "f".repeat(64) })
          .expect(400)
      ).body.error.code,
    ).toBe("INVALID_SIGNATURE");

    const forged = await http()
      .post("/api/v1/payments/webhooks/mock")
      .set("content-type", "application/json")
      .set("x-mock-signature", "deadbeef")
      .set("x-mock-event-id", "evt-forged")
      .send({ event: "payment.captured", payment: { id: paid.paymentId } })
      .expect(400);
    expect(forged.body.error.code).toBe("INVALID_SIGNATURE");

    // A correctly signed payment for ₹1 doesn't buy a ₹199 plan.
    const cheap = gateway.pay(order.gatewayOrderId, 100, "captured");
    await a.post(`/api/v1/orders/${order.orderId}/verify`).send(cheap).expect(200);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.orderId } })).status).toBe(
      "created",
    );
    expect(await prisma.subscription.count({ where: { orderId: order.orderId } })).toBe(0);
  });

  it("a failed payment can be retried on the same order", async () => {
    const { a } = await verifiedStudent();
    const order = (await a.post("/api/v1/orders").send({ planId }).expect(201)).body.data;
    const failed = (
      await a
        .post("/api/v1/payments/mock/checkout")
        .send({ orderId: order.orderId, outcome: "failed" })
        .expect(200)
    ).body.data;
    expect(
      (await a.post(`/api/v1/orders/${order.orderId}/verify`).send(failed).expect(200)).body.data
        .status,
    ).toBe("failed");
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.orderId } })).status).toBe(
      "failed",
    );

    const ok = (
      await a
        .post("/api/v1/payments/mock/checkout")
        .send({ orderId: order.orderId, outcome: "captured" })
        .expect(200)
    ).body.data;
    expect(
      (await a.post(`/api/v1/orders/${order.orderId}/verify`).send(ok).expect(200)).body.data
        .status,
    ).toBe("paid");
  });

  it("buying again extends the current subscription instead of overlapping", async () => {
    const { a } = await verifiedStudent();
    await buy(a);
    await buy(a);
    const subs = (await a.get("/api/v1/me/subscriptions")).body.data as {
      startsAt: string;
      endsAt: string;
    }[];
    expect(subs).toHaveLength(2);
    const [later, first] = subs; // newest end first
    expect(later!.startsAt).toBe(first!.endsAt);
  });

  it("refunds end access; only refunds.create can refund", async () => {
    const { a } = await verifiedStudent();
    const { order } = await buy(a);
    await a.post(`/api/v1/tests/${premiumTestId}/attempts`).expect(200);

    const support = await acceptInvite(
      app,
      await inviteAs(root, uniqueEmail("support"), "Support", app),
    );
    await support.agent
      .post("/api/v1/admin/commerce/refunds")
      .send({ orderId: order.orderId, reason: "Asked for refund" })
      .expect(403);
    const finance = await acceptInvite(
      app,
      await inviteAs(root, uniqueEmail("finance"), "Finance", app),
    );
    const refund = (
      await finance.agent
        .post("/api/v1/admin/commerce/refunds")
        .send({ orderId: order.orderId, reason: "Asked within 7 days" })
        .expect(201)
    ).body.data;
    expect(refund).toMatchObject({ status: "pending", amountPaise: 19900 });
    expect(
      (
        await finance.agent
          .post("/api/v1/admin/commerce/refunds")
          .send({ orderId: order.orderId, reason: "again" })
          .expect(409)
      ).body.error.code,
    ).toBe("REFUND_EXISTS");

    await waitFor(
      async () =>
        (await prisma.order.findUniqueOrThrow({ where: { id: order.orderId } })).status ===
        "refunded",
    );
    expect((await prisma.refund.findUniqueOrThrow({ where: { id: refund.id } })).status).toBe(
      "processed",
    );
    const sub = await prisma.subscription.findFirstOrThrow({ where: { orderId: order.orderId } });
    expect(sub.status).toBe("revoked");
    // Premium content is locked again (the running attempt from before is theirs to finish, a new start isn't allowed)
    const attempt = await prisma.testAttempt.findFirstOrThrow({
      where: { testId: premiumTestId, user: { orders: { some: { id: order.orderId } } } },
    });
    await a.post(`/api/v1/attempts/${attempt.id}/submit`).send({}).expect(200);
    expect(
      (await a.post(`/api/v1/tests/${premiumTestId}/attempts`).expect(403)).body.error.code,
    ).toBe("SUBSCRIPTION_REQUIRED");
    // Receipt still downloadable, marked refunded
    await a.get(`/api/v1/me/orders/${order.orderId}/receipt.pdf`).expect(200);
  });

  it("admins grant, extend and revoke subscriptions (audited)", async () => {
    const { a, email } = await verifiedStudent();
    const granted = (
      await root.agent
        .post("/api/v1/admin/commerce/subscriptions")
        .send({ user: email, planId, durationDays: 7, note: "Topper scholarship" })
        .expect(201)
    ).body.data;
    expect(granted).toMatchObject({ source: "manual", note: "Topper scholarship" });
    await a.post(`/api/v1/tests/${premiumTestId}/attempts`).expect(200);

    const extended = (
      await root.agent
        .post(`/api/v1/admin/commerce/subscriptions/${granted.id}/extend`)
        .send({ days: 3, note: "Server downtime" })
        .expect(200)
    ).body.data;
    expect(new Date(extended.endsAt).getTime() - new Date(granted.endsAt).getTime()).toBe(
      3 * 86_400_000,
    );
    await root.agent
      .post(`/api/v1/admin/commerce/subscriptions/${granted.id}/revoke`)
      .send({ note: "Granted by mistake" })
      .expect(200);
    expect((await a.get("/api/v1/me/subscriptions")).body.data[0].active).toBe(false);

    const log = (
      await root.agent.get(
        `/api/v1/admin/audit-logs?entityType=subscription&entityId=${granted.id}`,
      )
    ).body.data.map((e: { action: string }) => e.action);
    expect(log).toEqual(["subscription.revoke", "subscription.extend", "subscription.grant"]);
  });

  it("orders list, order detail and revenue stats for Finance", async () => {
    const finance = await acceptInvite(
      app,
      await inviteAs(root, uniqueEmail("fin2"), "Finance", app),
    );
    const stats = (await finance.agent.get("/api/v1/admin/commerce/stats").expect(200)).body.data;
    expect(stats.paidOrders).toBeGreaterThanOrEqual(6);
    expect(stats.refundedPaise).toBe(19900);
    expect(stats.revenuePaise).toBe(stats.paidOrders * 19900 - 19900);
    expect(stats.daily.length).toBeGreaterThanOrEqual(1);

    const list = (
      await finance.agent.get("/api/v1/admin/commerce/orders?status=refunded").expect(200)
    ).body;
    expect(list.meta.total).toBe(1);
    const detail = (
      await finance.agent.get(`/api/v1/admin/commerce/orders/${list.data[0].id}`).expect(200)
    ).body.data;
    expect(detail).toMatchObject({
      status: "refunded",
      payments: [{ status: "refunded" }],
      refunds: [{ status: "processed" }],
    });
    // Roles without orders.read (e.g. Content Manager) can't see revenue or orders
    const cm = await acceptInvite(
      app,
      await inviteAs(root, uniqueEmail("cm2"), "Content Manager", app),
    );
    await cm.agent.get("/api/v1/admin/commerce/stats").expect(403);
    await cm.agent.get("/api/v1/admin/commerce/orders").expect(403);
  });

  it("lists active plans publicly and hides inactive ones", async () => {
    const plans = (await http().get("/api/v1/plans?exam=rpsc-programmer").expect(200)).body.data;
    expect(plans.map((p: { slug: string }) => p.slug)).toEqual(
      expect.arrayContaining(["programmer-30", "rpsc-programmer-6-months", "all-exams-1-year"]),
    );
    await root.agent
      .patch(`/api/v1/admin/commerce/plans/${planId}`)
      .send({ isActive: false })
      .expect(200);
    await http().get("/api/v1/plans/programmer-30").expect(404);
    const { a } = await verifiedStudent();
    expect((await a.post("/api/v1/orders").send({ planId }).expect(404)).body.error.code).toBe(
      "PLAN_NOT_FOUND",
    );
    await root.agent
      .patch(`/api/v1/admin/commerce/plans/${planId}`)
      .send({ isActive: true })
      .expect(200);
  });
});

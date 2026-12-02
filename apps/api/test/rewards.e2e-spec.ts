import { type INestApplication } from "@nestjs/common";
import request from "supertest";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { PointsService } from "../src/modules/rewards/points.service.js";
import { ReferralsService } from "../src/modules/rewards/referrals.service.js";
import { acceptInvite, bootstrapSuperAdmin, inviteAs, type TestAdmin } from "./admin-helpers.js";
import { createTestApp } from "./create-app.js";
import { resetDatabase, uniqueEmail } from "./helpers.js";

type Agent = ReturnType<typeof request.agent>;
const DAY = 86_400_000;

async function waitFor<T>(fn: () => Promise<T | null | undefined | false>, ms = 5000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error("Timed out waiting");
    await new Promise((r) => setTimeout(r, 100));
  }
}

describe("Referrals, affiliates and points (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let points: PointsService;
  let referrals: ReferralsService;
  let root: TestAdmin;
  let planId: string; // ₹499

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    points = app.get(PointsService);
    referrals = app.get(ReferralsService);
    await resetDatabase(app);
    root = await bootstrapSuperAdmin(app);
    planId = (
      await root.agent
        .post("/api/v1/admin/commerce/plans")
        .send({
          name: "All 6 months",
          nameHi: "सभी 6 महीने",
          slug: "all-6",
          pricePaise: 49900,
          durationDays: 180,
        })
        .expect(201)
    ).body.data.id;
  });

  afterAll(async () => {
    await app.close();
  });

  async function student(opts: { referralCode?: string; name?: string } = {}) {
    const a = request.agent(app.getHttpServer());
    const email = uniqueEmail("rw");
    const res = await a
      .post("/api/v1/auth/register")
      .send({
        email,
        password: "student pass 1",
        fullName: opts.name ?? "Reward Student",
        ...(opts.referralCode ? { referralCode: opts.referralCode } : {}),
      })
      .expect(201);
    const userId: string = res.body.data.id;
    await prisma.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
    const { referralCode, publicId } = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    return { a, userId, email, referralCode, publicId };
  }

  async function pay(
    a: Agent,
    opts: { usePoints?: boolean; outcome?: "captured" | "failed" } = {},
  ) {
    const order = (
      await a
        .post("/api/v1/orders")
        .send({ planId, usePoints: opts.usePoints ?? false })
        .expect(201)
    ).body.data;
    const outcome = opts.outcome ?? "captured";
    const paid = (
      await a
        .post("/api/v1/payments/mock/checkout")
        .send({ orderId: order.orderId, outcome })
        .expect(200)
    ).body.data;
    await a.post(`/api/v1/orders/${order.orderId}/verify`).send(paid).expect(200);
    const want = outcome === "captured" ? "paid" : "failed";
    await waitFor(async () => {
      const ev = await prisma.paymentEvent.findFirst({
        where: {
          processedAt: { not: null },
          payload: { path: ["payment", "id"], equals: paid.paymentId },
        },
      });
      const o = await prisma.order.findUnique({ where: { id: order.orderId } });
      return ev && o?.status === want;
    });
    return prisma.order.findUniqueOrThrow({ where: { id: order.orderId } });
  }

  const balance = async (a: Agent) =>
    (await a.get("/api/v1/me/points").expect(200)).body.data.balance as number;
  const unflag = (refereeId: string) =>
    prisma.referral.update({ where: { refereeId }, data: { flags: { reasons: [] } } });

  async function refund(orderId: string) {
    await root.agent
      .post("/api/v1/admin/commerce/refunds")
      .send({ orderId, reason: "Test refund" })
      .expect(201);
    await waitFor(
      async () =>
        (await prisma.order.findUnique({ where: { id: orderId } }))?.status === "refunded",
    );
  }

  it("records a referral at signup and shows public code info", async () => {
    const referrer = await student({ name: "Meena Sharma" });
    const referee = await student({ referralCode: referrer.referralCode.toLowerCase() });
    const r = await prisma.referral.findUniqueOrThrow({ where: { refereeId: referee.userId } });
    expect(r).toMatchObject({
      referrerId: referrer.userId,
      status: "pending",
      codeUsed: referrer.referralCode,
    });
    // Same machine as the referrer in tests → flagged for review.
    expect((r.flags as { reasons: string[] }).reasons).toContain("same_ip_as_referrer");

    const info = (
      await request(app.getHttpServer())
        .get(`/api/v1/referrals/codes/${referrer.referralCode}`)
        .expect(200)
    ).body.data;
    expect(info).toEqual({
      code: referrer.referralCode,
      kind: "referral",
      name: "Meena",
      discountPercent: 10,
    });
    await request(app.getHttpServer()).get("/api/v1/referrals/codes/NOPE1234").expect(404);
  });

  it("referee discount on the first order only; reward held, then paid out", async () => {
    const referrer = await student({ name: "Arjun Singh" });
    const referee = await student({ referralCode: referrer.referralCode, name: "Kiran Rao" });
    await unflag(referee.userId);

    const quote = (await referee.a.get(`/api/v1/checkout/quote?planId=${planId}`).expect(200)).body
      .data;
    expect(quote).toMatchObject({ basePaise: 49900, discountPaise: 4990, amountPaise: 44910 });
    expect(quote.discount).toEqual({ code: referrer.referralCode, kind: "referral", percent: 10 });

    const order = await pay(referee.a);
    expect(order).toMatchObject({
      discountPaise: 4990,
      amountPaise: 44910,
      referralCodeUsed: referrer.referralCode,
    });
    let r = await prisma.referral.findUniqueOrThrow({ where: { refereeId: referee.userId } });
    expect(r).toMatchObject({ status: "qualified", qualifiedOrderId: order.id, rewardPoints: 50 });
    expect(r.holdUntil!.getTime() - order.paidAt!.getTime()).toBe(7 * DAY);

    // Second order: no discount any more.
    const again = (await referee.a.get(`/api/v1/checkout/quote?planId=${planId}`).expect(200)).body
      .data;
    expect(again.discountPaise).toBe(0);

    expect(await referrals.releaseDue(new Date())).toBe(0); // still held
    expect(await referrals.releaseDue(new Date(Date.now() + 8 * DAY))).toBeGreaterThanOrEqual(1);
    r = await prisma.referral.findUniqueOrThrow({ where: { refereeId: referee.userId } });
    expect(r.status).toBe("rewarded");
    expect(await balance(referrer.a)).toBe(50);
    expect(await referrals.releaseDue(new Date(Date.now() + 8 * DAY))).toBe(0); // idempotent
    expect(await balance(referrer.a)).toBe(50);

    const summary = (await referrer.a.get("/api/v1/me/referrals").expect(200)).body.data;
    expect(summary.stats).toEqual({ signedUp: 1, qualified: 0, rewarded: 1, pointsEarned: 50 });
    expect(summary.recent[0]).toMatchObject({
      name: "Kiran",
      status: "rewarded",
      rewardPoints: 50,
    });
    expect(summary.path).toBe(`/r/${referrer.referralCode}`);
  });

  it("flagged referrals wait for an admin; reject stops the reward", async () => {
    const referrer = await student();
    const referee = await student({ referralCode: referrer.referralCode });
    await pay(referee.a);
    expect(await referrals.releaseDue(new Date(Date.now() + 8 * DAY))).toBe(0); // flagged
    const list = (
      await root.agent
        .get("/api/v1/admin/rewards/referrals?flagged=true&status=qualified")
        .expect(200)
    ).body;
    const row = list.data.find((x: { refereeId: string }) => x.refereeId === referee.userId);
    expect(row.flagged).toBe(true);

    // Approve after the hold has passed → paid at once.
    await prisma.referral.update({
      where: { id: row.id },
      data: { holdUntil: new Date(Date.now() - 1000) },
    });
    await root.agent
      .post(`/api/v1/admin/rewards/referrals/${row.id}/approve`)
      .send({ note: "Siblings, checked" })
      .expect(200);
    expect(await balance(referrer.a)).toBe(50);
    expect(
      await prisma.auditLog.findFirst({ where: { action: "referral.approve", entityId: row.id } }),
    ).toBeTruthy();

    const other = await student({ referralCode: referrer.referralCode });
    const r2 = await prisma.referral.findUniqueOrThrow({ where: { refereeId: other.userId } });
    await root.agent
      .post(`/api/v1/admin/rewards/referrals/${r2.id}/reject`)
      .send({ note: "Same person" })
      .expect(200);
    await pay(other.a);
    // Rejected referral: no discount and never qualifies.
    const o = await prisma.order.findFirstOrThrow({
      where: { userId: other.userId, status: "paid" },
    });
    expect(o.discountPaise).toBe(0);
    expect((await prisma.referral.findUniqueOrThrow({ where: { id: r2.id } })).status).toBe(
      "rejected",
    );
    await root.agent
      .post(`/api/v1/admin/rewards/referrals/${r2.id}/approve`)
      .send({ note: "again" })
      .expect(409);
  });

  it("refunds: before payout the referral is rejected; after payout the reward is clawed back", async () => {
    const referrer = await student();
    const early = await student({ referralCode: referrer.referralCode });
    await unflag(early.userId);
    const o1 = await pay(early.a);
    await refund(o1.id);
    expect(
      (await prisma.referral.findUniqueOrThrow({ where: { refereeId: early.userId } })).status,
    ).toBe("rejected");

    const late = await student({ referralCode: referrer.referralCode });
    await unflag(late.userId);
    const o2 = await pay(late.a);
    await referrals.releaseDue(new Date(Date.now() + 8 * DAY));
    expect(await balance(referrer.a)).toBe(50);
    await refund(o2.id);
    expect(await balance(referrer.a)).toBe(0);
    const r = await prisma.referral.findUniqueOrThrow({ where: { refereeId: late.userId } });
    expect(r.status).toBe("rejected");
    expect(r.rejectReason).toMatch(/50 points taken back/);
  });

  it("redeems points at checkout, returns them on failure and on refund", async () => {
    const s = await student();
    await root.agent
      .post("/api/v1/admin/rewards/points/adjust")
      .send({ user: s.publicId, points: 500, note: "Contest prize" })
      .expect(201);
    expect(await balance(s.a)).toBe(500);

    const q = (await s.a.get(`/api/v1/checkout/quote?planId=${planId}&usePoints=true`).expect(200))
      .body.data;
    // 20% of ₹499 = ₹99.80 → 99 points at ₹1 each
    expect(q).toMatchObject({
      pointsBalance: 500,
      pointsUsable: 99,
      pointsUsed: 99,
      pointsDiscountPaise: 9900,
      amountPaise: 40000,
    });

    const failed = await pay(s.a, { usePoints: true, outcome: "failed" });
    expect(failed.pointsUsed).toBe(99);
    expect(failed.pointsReleasedAt).not.toBeNull();
    expect(await balance(s.a)).toBe(500);

    const paid = await pay(s.a, { usePoints: true });
    expect(paid).toMatchObject({ pointsUsed: 99, pointValuePaise: 100, amountPaise: 40000 });
    expect(await balance(s.a)).toBe(401);

    await refund(paid.id);
    expect(await balance(s.a)).toBe(500);
    const types = (await s.a.get("/api/v1/me/points/history").expect(200)).body.data.map(
      (t: { type: string }) => t.type,
    );
    expect(types).toEqual(["refund", "redeem", "refund", "redeem", "admin_adjust"]);
  });

  it("returns points from abandoned orders, and re-takes them if the payment arrives late", async () => {
    const s = await student();
    await prisma.$transaction((tx) =>
      points.credit(tx, { userId: s.userId, points: 200, type: "earn", source: "admin" }),
    );
    const order = (await s.a.post("/api/v1/orders").send({ planId, usePoints: true }).expect(201))
      .body.data;
    expect(await balance(s.a)).toBe(101);
    await prisma.order.update({
      where: { id: order.orderId },
      data: { createdAt: new Date(Date.now() - 3 * 3600_000) },
    });
    expect(await points.releaseAbandoned()).toBe(99);
    expect(await balance(s.a)).toBe(200);
    expect(await points.releaseAbandoned()).toBe(0);

    const paid = (
      await s.a
        .post("/api/v1/payments/mock/checkout")
        .send({ orderId: order.orderId, outcome: "captured" })
        .expect(200)
    ).body.data;
    await s.a.post(`/api/v1/orders/${order.orderId}/verify`).send(paid).expect(200);
    expect(await balance(s.a)).toBe(101);
  });

  it("spends soonest-expiring points first and expires what's left", async () => {
    const s = await student();
    const soon = new Date(Date.now() + 5 * DAY);
    const later = new Date(Date.now() + 200 * DAY);
    await prisma.$transaction(async (tx) => {
      await points.credit(tx, {
        userId: s.userId,
        points: 30,
        type: "earn",
        source: "admin",
        expiresAt: later,
      });
      await points.credit(tx, {
        userId: s.userId,
        points: 20,
        type: "earn",
        source: "admin",
        expiresAt: soon,
      });
    });
    const summary = (await s.a.get("/api/v1/me/points").expect(200)).body.data;
    expect(summary.expiringSoon).toEqual([{ points: 20, expiresAt: soon.toISOString() }]);

    await prisma.$transaction((tx) =>
      points.debit(tx, { userId: s.userId, points: 25, type: "redeem", source: "order" }),
    );
    const lots = await prisma.pointTransaction.findMany({
      where: { userId: s.userId, points: { gt: 0 } },
      orderBy: { expiresAt: "asc" },
    });
    expect(lots.map((l) => l.remaining)).toEqual([0, 25]);

    expect(await points.expireDue(new Date(Date.now() + 300 * DAY))).toBe(25);
    expect(await balance(s.a)).toBe(0);
    expect(await points.expireDue(new Date(Date.now() + 300 * DAY))).toBe(0);
  });

  it("never overspends under concurrent checkouts", async () => {
    const s = await student();
    await prisma.$transaction((tx) =>
      points.credit(tx, { userId: s.userId, points: 100, type: "earn", source: "admin" }),
    );
    const tries = await Promise.allSettled(
      [1, 2, 3].map(() =>
        prisma.$transaction((tx) =>
          points.debit(tx, { userId: s.userId, points: 60, type: "redeem", source: "order" }),
        ),
      ),
    );
    expect(tries.filter((t) => t.status === "fulfilled")).toHaveLength(1);
    expect(await balance(s.a)).toBe(40);
  });

  it("affiliate codes give their own discount; codes can't clash with students'", async () => {
    const someone = await student();
    await root.agent
      .post("/api/v1/admin/rewards/affiliates")
      .send({ name: "Clash", code: someone.referralCode, refereeDiscountPercent: 5 })
      .expect(409);
    const aff = (
      await root.agent
        .post("/api/v1/admin/rewards/affiliates")
        .send({ name: "Tech Guru", code: "guru25", refereeDiscountPercent: 25 })
        .expect(201)
    ).body.data;
    expect(aff.code).toBe("GURU25");
    const info = (
      await request(app.getHttpServer()).get("/api/v1/referrals/codes/guru25").expect(200)
    ).body.data;
    expect(info).toEqual({
      code: "GURU25",
      kind: "affiliate",
      name: "Tech Guru",
      discountPercent: 25,
    });

    const s = await student({ referralCode: "GURU25" });
    expect(await prisma.referral.findUnique({ where: { refereeId: s.userId } })).toBeNull();
    const order = await pay(s.a);
    expect(order).toMatchObject({ discountPaise: 12475, referralCodeUsed: "GURU25" });

    const list = (await root.agent.get("/api/v1/admin/rewards/affiliates").expect(200)).body.data;
    expect(list.find((x: { code: string }) => x.code === "GURU25")).toMatchObject({
      signups: 1,
      paidOrders: 1,
      revenuePaise: 37425,
    });

    // Deactivated: new signups with it get nothing.
    await root.agent
      .patch(`/api/v1/admin/rewards/affiliates/${aff.id}`)
      .send({ isActive: false })
      .expect(200);
    const t = await student({ referralCode: "GURU25" });
    expect(
      (await t.a.get(`/api/v1/checkout/quote?planId=${planId}`).expect(200)).body.data
        .discountPaise,
    ).toBe(0);
  });

  it("settings drive rewards; admin points adjustments are permissioned and audited", async () => {
    const support = await acceptInvite(
      app,
      await inviteAs(root, uniqueEmail("sup"), "Support", app),
    );
    const finance = await acceptInvite(
      app,
      await inviteAs(root, uniqueEmail("fin"), "Finance", app),
    );
    await support.agent
      .put("/api/v1/admin/rewards/settings")
      .send({ max_redeem_percent: 50 })
      .expect(403);
    await finance.agent
      .put("/api/v1/admin/rewards/settings")
      .send({ max_redeem_percent: 50 })
      .expect(403);
    await root.agent
      .put("/api/v1/admin/rewards/settings")
      .send({ max_redeem_percent: 95 })
      .expect(400);
    const updated = (
      await root.agent
        .put("/api/v1/admin/rewards/settings")
        .send({ max_redeem_percent: 50 })
        .expect(200)
    ).body.data;
    expect(updated.max_redeem_percent).toBe(50);
    expect(await prisma.auditLog.findFirst({ where: { action: "settings.update" } })).toBeTruthy();

    const s = await student();
    await support.agent
      .post("/api/v1/admin/rewards/points/adjust")
      .send({ user: s.email, points: 10, note: "nope" })
      .expect(403);
    await finance.agent
      .post("/api/v1/admin/rewards/points/adjust")
      .send({ user: s.email, points: 300, note: "Goodwill" })
      .expect(201);
    const q = (await s.a.get(`/api/v1/checkout/quote?planId=${planId}&usePoints=1`).expect(200))
      .body.data;
    expect(q.pointsUsable).toBe(249); // 50% of ₹499
    const over = await finance.agent
      .post("/api/v1/admin/rewards/points/adjust")
      .send({ user: s.email, points: -301, note: "Too much" })
      .expect(409);
    expect(over.body.error.code).toBe("INSUFFICIENT_POINTS");
    await finance.agent
      .post("/api/v1/admin/rewards/points/adjust")
      .send({ user: s.email, points: -100, note: "Correction" })
      .expect(201);
    const lookup = (
      await finance.agent.get(`/api/v1/admin/rewards/points?user=${s.publicId}`).expect(200)
    ).body.data;
    expect(lookup.summary.balance).toBe(200);
    expect(lookup.history.data).toHaveLength(2);
    expect(
      await prisma.auditLog.count({ where: { action: "points.adjust", entityId: s.userId } }),
    ).toBe(2);

    await root.agent
      .put("/api/v1/admin/rewards/settings")
      .send({ max_redeem_percent: 20 })
      .expect(200);
  });
});

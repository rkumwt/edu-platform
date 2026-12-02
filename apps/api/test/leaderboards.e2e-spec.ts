import { type INestApplication } from "@nestjs/common";
import request from "supertest";
import { LeaderboardComputeService } from "../src/modules/leaderboards/leaderboard-compute.service.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { acceptInvite, bootstrapSuperAdmin, inviteAs, type TestAdmin } from "./admin-helpers.js";
import { createTestApp } from "./create-app.js";
import { resetDatabase, uniqueEmail } from "./helpers.js";

const DAY = 86_400_000;
const FORBIDDEN_KEYS = [
  "email",
  "phone",
  "publicId",
  "id",
  "userId",
  "points",
  "orders",
  "referralCode",
];

/** Every key anywhere in a JSON value. */
function keysDeep(v: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) v.forEach((x) => keysDeep(x, out));
  else if (v && typeof v === "object")
    for (const [k, x] of Object.entries(v)) {
      out.add(k);
      keysDeep(x, out);
    }
  return out;
}

describe("Leaderboards & public profiles (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let compute: LeaderboardComputeService;
  let root: TestAdmin;
  let examId: string;
  let testIds: string[];
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    compute = app.get(LeaderboardComputeService);
    await resetDatabase(app);
    root = await bootstrapSuperAdmin(app);
    examId = (await prisma.exam.findUniqueOrThrow({ where: { slug: "rpsc-programmer" } })).id;
    testIds = [];
    for (let i = 1; i <= 4; i++)
      testIds.push(
        (
          await prisma.test.create({
            data: {
              examId,
              title: `Board test ${i}`,
              durationMin: 30,
              status: "published",
              isFree: true,
            },
          })
        ).id,
      );
  });

  afterAll(async () => {
    await app.close();
  });

  async function student(name: string, username: string) {
    const a = request.agent(app.getHttpServer());
    const res = await a
      .post("/api/v1/auth/register")
      .send({ email: uniqueEmail("lb"), password: "student pass 1", fullName: name })
      .expect(201);
    const userId: string = res.body.data.id;
    await prisma.userProfile.update({ where: { userId }, data: { username, district: "jaipur" } });
    await prisma.userTargetExam.create({ data: { userId, examId } });
    return { a, userId, username };
  }

  /** A submitted attempt with a given score out of 10, `daysAgo` days before now. */
  async function attempt(
    userId: string,
    testIdx: number,
    score: number,
    opts: { daysAgo?: number; ranked?: boolean; attemptNo?: number; secs?: number } = {},
  ) {
    const at = new Date(Date.now() - (opts.daysAgo ?? 0) * DAY);
    const correct = Math.max(0, Math.round(score));
    await prisma.testAttempt.create({
      data: {
        userId,
        testId: testIds[testIdx]!,
        attemptNo: opts.attemptNo ?? 1,
        status: "submitted",
        score,
        maxScore: 10,
        correct,
        wrong: 10 - correct,
        unanswered: 0,
        timeTakenSec: opts.secs ?? 600,
        isRanked: opts.ranked ?? true,
        startedAt: new Date(at.getTime() - 600_000),
        deadlineAt: at,
        submittedAt: at,
      },
    });
  }

  it("ranks by summed percentages, honours privacy, and leaks nothing private", async () => {
    const asha = await student("Asha Verma", "asha_v");
    const bina = await student("Bina Joshi", "bina_j");
    const chetan = await student("Chetan Rao", "chetan_r");
    const dev = await student("Dev Patel", "dev_p");

    // Asha: two tests this week (80% + 70% = 150)
    await attempt(asha.userId, 0, 8);
    await attempt(asha.userId, 1, 7);
    // Bina: one test, 90%; plus a practice retake that must not count
    await attempt(bina.userId, 0, 9);
    await attempt(bina.userId, 0, 10, { ranked: false, attemptNo: 2 });
    // Chetan: 150 too, but this week only 60 (90 was 40 days ago)
    await attempt(chetan.userId, 2, 6);
    await attempt(chetan.userId, 3, 9, { daysAgo: 40 });
    // Dev: negative score clamps to 0
    await attempt(dev.userId, 1, -1);

    await prisma.userProfile.update({
      where: { userId: chetan.userId },
      data: { showOnLeaderboard: false },
    });
    await prisma.userProfile.update({
      where: { userId: bina.userId },
      data: { isPublic: false, showDistrict: false },
    });

    await compute.recomputeAll();
    // Rebuilding again replaces, never duplicates.
    await compute.recomputeAll();

    const all = (
      await http().get("/api/v1/public/leaderboards/rpsc-programmer?period=all_time").expect(200)
    ).body.data;
    expect(
      all.rows.map((r: { displayName: string | null; score: number; rank: number }) => [
        r.displayName,
        r.score,
        r.rank,
      ]),
    ).toEqual([
      ["Asha Verma", 150, 1],
      [null, 150, 1], // Chetan, anonymous; same score and accuracy → shared rank
      ["Bina Joshi", 90, 3],
      ["Dev Patel", 0, 4],
    ]);
    const [ashaRow, chetanRow, binaRow] = all.rows;
    expect(ashaRow).toMatchObject({
      username: "asha_v",
      district: "jaipur",
      testsTaken: 2,
      anonymous: false,
    });
    expect(chetanRow).toMatchObject({
      anonymous: true,
      username: null,
      district: null,
      avatarUrl: null,
    });
    expect(binaRow).toMatchObject({ username: null, district: null }); // private profile: no link

    const weekly = (await http().get("/api/v1/public/leaderboards/rpsc-programmer").expect(200))
      .body.data;
    expect(weekly.period).toBe("weekly");
    expect(weekly.rows.find((r: { rank: number; score: number }) => r.score === 60)).toBeTruthy();
    expect(weekly.computedAt).not.toBeNull();

    for (const k of FORBIDDEN_KEYS) expect(keysDeep(all).has(k)).toBe(false);
    await http().get("/api/v1/public/leaderboards/no-such-exam").expect(404);
    await http().get("/api/v1/public/leaderboards/rpsc-programmer?period=daily").expect(400);
  });

  it("public profiles: whitelisted stats, private and hidden profiles", async () => {
    const e = await student("Esha Nair", "esha_n");
    await attempt(e.userId, 0, 10, { daysAgo: 2 });
    await attempt(e.userId, 1, 5, { daysAgo: 1 });
    await attempt(e.userId, 2, 7, { daysAgo: 0 });
    await compute.recomputeAll();

    const p = (await http().get("/api/v1/public/profiles/ESHA_N").expect(200)).body.data;
    expect(p).toMatchObject({
      username: "esha_n",
      isPrivate: false,
      fullName: "Esha Nair",
      district: "jaipur",
    });
    const exam = p.exams.find((x: { slug: string }) => x.slug === "rpsc-programmer");
    expect(exam).toMatchObject({
      testsTaken: 3,
      avgScore: 73.33,
      accuracy: 73.33,
      currentStreak: 3,
    });
    expect(exam.ranks.all_time.rank).toBeGreaterThan(0);
    expect(p.recentTests[0]).toMatchObject({ title: "Board test 3", percent: 70 });
    expect(p.recentTests[0].rank).toBeGreaterThanOrEqual(1);
    for (const k of FORBIDDEN_KEYS) expect(keysDeep(p).has(k)).toBe(false);

    // Hide scores → no stats; anonymous on boards → no ranks
    await e.a.patch("/api/v1/me/profile").send({ showScores: false }).expect(200);
    expect(
      (await http().get("/api/v1/public/profiles/esha_n").expect(200)).body.data.exams,
    ).toBeNull();
    await e.a
      .patch("/api/v1/me/profile")
      .send({ showScores: true, showOnLeaderboard: false })
      .expect(200);
    const anon = (await http().get("/api/v1/public/profiles/esha_n").expect(200)).body.data;
    expect(anon.exams[0].ranks).toEqual({});

    // Private → only the username
    await e.a.patch("/api/v1/me/profile").send({ isPublic: false }).expect(200);
    const priv = (await http().get("/api/v1/public/profiles/esha_n").expect(200)).body.data;
    expect(priv).toMatchObject({
      username: "esha_n",
      isPrivate: true,
      fullName: null,
      exams: null,
    });
    await http().get("/api/v1/public/profiles/nobody_here").expect(404);
  });

  it("my rank widget data", async () => {
    const f = await student("Farah Khan", "farah_k");
    await attempt(f.userId, 3, 10);
    await compute.recomputeAll();
    const r = (await f.a.get("/api/v1/me/rank").expect(200)).body.data;
    const exam = r.exams.find((x: { slug: string }) => x.slug === "rpsc-programmer");
    expect(exam.ranks.weekly).toMatchObject({ score: 100 });
    expect(exam.ranks.weekly.rank).toBeGreaterThanOrEqual(1);
    expect(exam.ranks.weekly.total).toBeGreaterThanOrEqual(exam.ranks.weekly.rank);
    expect(exam.currentStreak).toBe(1);
    await http().get("/api/v1/me/rank").expect(401);
  });

  it("admin hides a profile, renames a user and manages reserved usernames", async () => {
    const g = await student("Gopal Das", "gopal_d");
    await attempt(g.userId, 0, 6);
    const { publicId } = await prisma.user.findUniqueOrThrow({ where: { id: g.userId } });
    const support = await acceptInvite(
      app,
      await inviteAs(root, uniqueEmail("sup"), "Support", app),
    );
    const cm = await acceptInvite(
      app,
      await inviteAs(root, uniqueEmail("cm"), "Content Manager", app),
    );

    await cm.agent
      .post(`/api/v1/admin/users/${publicId}/profile-visibility`)
      .send({ hidden: true, reason: "Rude bio" })
      .expect(403);
    await support.agent
      .post(`/api/v1/admin/users/${publicId}/profile-visibility`)
      .send({ hidden: true })
      .expect(409);
    const hidden = (
      await support.agent
        .post(`/api/v1/admin/users/${publicId}/profile-visibility`)
        .send({ hidden: true, reason: "Rude bio" })
        .expect(200)
    ).body.data;
    expect(hidden.moderation.profileHiddenReason).toBe("Rude bio");
    await http().get("/api/v1/public/profiles/gopal_d").expect(404);
    await compute.recomputeAll();
    const board = (
      await http().get("/api/v1/public/leaderboards/rpsc-programmer?period=all_time").expect(200)
    ).body.data;
    expect(
      board.rows.some((r: { displayName: string | null }) => r.displayName === "Gopal Das"),
    ).toBe(false);
    expect(
      await prisma.auditLog.findFirst({ where: { action: "user.profile_hide" } }),
    ).toBeTruthy();

    await support.agent
      .post(`/api/v1/admin/users/${publicId}/profile-visibility`)
      .send({ hidden: false })
      .expect(200);
    await http().get("/api/v1/public/profiles/gopal_d").expect(200);

    // Reserved usernames
    await support.agent
      .post("/api/v1/admin/reserved-usernames")
      .send({ name: "Topper" })
      .expect(201);
    await support.agent
      .post("/api/v1/admin/reserved-usernames")
      .send({ name: "topper" })
      .expect(409);
    await support.agent
      .post("/api/v1/admin/reserved-usernames")
      .send({ name: "gopal_d" })
      .expect(409); // in use
    const list = (await support.agent.get("/api/v1/admin/reserved-usernames?q=topp").expect(200))
      .body.data;
    expect(list.map((r: { name: string }) => r.name)).toEqual(["topper"]);
    expect(
      (await g.a.get("/api/v1/me/username-availability?username=topper")).body.data,
    ).toMatchObject({ available: false, reason: "reserved" });
    const renamed = await support.agent
      .patch(`/api/v1/admin/users/${publicId}`)
      .send({ username: "topper" })
      .expect(409);
    expect(renamed.body.error.code).toBe("USERNAME_RESERVED");
    await support.agent
      .patch(`/api/v1/admin/users/${publicId}`)
      .send({ username: "gopal_das" })
      .expect(200);
    await http().get("/api/v1/public/profiles/gopal_das").expect(200);
    await support.agent.delete("/api/v1/admin/reserved-usernames/topper").expect(204);
    await support.agent.delete("/api/v1/admin/reserved-usernames/topper").expect(404);

    // Manual recompute needs settings.manage
    await support.agent.post("/api/v1/admin/leaderboards/recompute").expect(403);
    await root.agent.post("/api/v1/admin/leaderboards/recompute").expect(202);
  });
});

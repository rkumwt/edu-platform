import { type INestApplication } from "@nestjs/common";
import sharp from "sharp";
import request from "supertest";
import { uniqueTarget } from "../src/prisma/prisma-errors.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { createTestApp } from "./create-app.js";
import { resetDatabase, uniqueEmail } from "./helpers.js";

describe("Profile & onboarding (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await resetDatabase(app);
  });

  afterAll(async () => {
    await app.close();
  });

  async function signedIn(fullName = "Kavita Joshi") {
    const a = request.agent(app.getHttpServer());
    const email = uniqueEmail();
    const res = await a
      .post("/api/v1/auth/register")
      .send({ email, password: "password 123", fullName })
      .expect(201);
    return { a, email, me: res.body.data };
  }

  it("lists the seeded exams publicly", async () => {
    const res = await request(app.getHttpServer()).get("/api/v1/exams").expect(200);
    expect(res.body.data.map((e: { slug: string }) => e.slug)).toEqual([
      "rpsc-programmer",
      "rpsc-acp",
      "doit-informatics-assistant",
    ]);
  });

  it("onboards: target exams, language, district", async () => {
    const { a, me } = await signedIn();
    expect(me.profile.onboardingCompleted).toBe(false);
    const exams = (await a.get("/api/v1/exams")).body.data as { id: string }[];

    const bad = await a
      .post("/api/v1/me/onboarding")
      .send({ targetExamIds: [], preferredLanguage: "hi", district: "mumbai" })
      .expect(400);
    expect(bad.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual([
      "district",
      "targetExamIds",
    ]);

    const res = await a
      .post("/api/v1/me/onboarding")
      .send({
        targetExamIds: [exams[0]!.id, exams[2]!.id],
        preferredLanguage: "hi",
        district: "jaipur",
      })
      .expect(200);
    expect(res.body.data.profile).toMatchObject({
      onboardingCompleted: true,
      preferredLanguage: "hi",
      district: "jaipur",
    });
    expect(res.body.data.targetExams.map((e: { slug: string }) => e.slug)).toEqual([
      "rpsc-programmer",
      "doit-informatics-assistant",
    ]);

    const changed = await a
      .put("/api/v1/me/target-exams")
      .send({ examIds: [exams[1]!.id] })
      .expect(200);
    expect(changed.body.data.targetExams).toHaveLength(1);
    const unknown = await a
      .put("/api/v1/me/target-exams")
      .send({ examIds: [crypto.randomUUID()] })
      .expect(400);
    expect(unknown.body.error.code).toBe("INVALID_EXAM");
  });

  it("updates the profile and raises completion", async () => {
    const { a, me } = await signedIn();
    expect(me.profileCompletion).toBe(20); // name + username

    const res = await a
      .patch("/api/v1/me/profile")
      .send({
        bio: "Preparing for RPSC Programmer",
        phone: "98290 12345",
        city: "Jaipur",
        qualification: "MCA",
        showDistrict: false,
      })
      .expect(200);
    expect(res.body.data.profile).toMatchObject({
      phone: "+919829012345",
      city: "Jaipur",
      showDistrict: false,
    });
    expect(res.body.data.profileCompletion).toBe(60);

    await a.patch("/api/v1/me/profile").send({}).expect(400);
    await a.patch("/api/v1/me/profile").send({ phone: "123" }).expect(400);
  });

  it("checks and enforces username availability", async () => {
    const { a: first, me: firstMe } = await signedIn();
    const { a: second } = await signedIn();
    await first.patch("/api/v1/me/profile").send({ username: "Kavita_RJ" }).expect(200);
    expect((await first.get("/api/v1/me")).body.data.profile.username).toBe("kavita_rj");

    const check = (a: typeof first, u: string) =>
      a.get(`/api/v1/me/username-availability?username=${u}`).expect(200);
    expect((await check(second, "kavita_rj")).body.data).toEqual({
      username: "kavita_rj",
      available: false,
      reason: "taken",
    });
    expect((await check(first, "kavita_rj")).body.data.available).toBe(true); // your own
    expect((await check(second, "admin")).body.data.reason).toBe("reserved");
    expect((await check(second, "9lives")).body.data.reason).toBe("invalid");
    expect((await check(second, "fresh_name")).body.data.available).toBe(true);

    expect(
      (await second.patch("/api/v1/me/profile").send({ username: "KAVITA_RJ" }).expect(409)).body
        .error.code,
    ).toBe("USERNAME_TAKEN");
    expect(
      (await second.patch("/api/v1/me/profile").send({ username: "support" }).expect(409)).body
        .error.code,
    ).toBe("USERNAME_RESERVED");
    expect(firstMe.id).toBeTruthy();
  });

  it("reports which column a unique violation hit (Prisma 7 driver adapter)", async () => {
    const { me: a } = await signedIn();
    const { me: b } = await signedIn();
    const err = await prisma.userProfile
      .update({ where: { userId: b.id }, data: { username: a.profile.username } })
      .catch((e: unknown) => e);
    expect(uniqueTarget(err)).toContain("username");
  });

  it("uploads an avatar as a 256px WebP served from a public URL", async () => {
    const { a } = await signedIn();
    const jpg = await sharp({
      create: { width: 1200, height: 900, channels: 3, background: "#cc3366" },
    })
      .jpeg()
      .toBuffer();

    const res = await a
      .post("/api/v1/me/avatar")
      .attach("file", jpg, { filename: "me.jpg", contentType: "image/jpeg" })
      .expect(200);
    const url = new URL(res.body.data.profile.avatarUrl);
    expect(url.pathname).toMatch(/^\/api\/v1\/files\/public\/avatars\/[0-9a-f-]+\/[\w-]+\.webp$/);
    expect(url.search).toBe(""); // no signature needed

    const img = await request(app.getHttpServer()).get(url.pathname).expect(200);
    expect(img.headers["content-type"]).toBe("image/webp");
    expect(img.headers["cache-control"]).toContain("immutable");
    expect(await sharp(img.body as Buffer).metadata()).toMatchObject({
      width: 256,
      height: 256,
      format: "webp",
    });

    // Replacing deletes the old file; removing clears it.
    const second = await a
      .post("/api/v1/me/avatar")
      .attach("file", jpg, { filename: "b.jpg", contentType: "image/jpeg" })
      .expect(200);
    expect(second.body.data.profile.avatarUrl).not.toBe(res.body.data.profile.avatarUrl);
    await request(app.getHttpServer()).get(url.pathname).expect(404);
    const removed = await a.delete("/api/v1/me/avatar").expect(200);
    expect(removed.body.data.profile.avatarUrl).toBeNull();
  });

  it("rejects bad avatar uploads", async () => {
    const { a } = await signedIn();
    const gif = await a
      .post("/api/v1/me/avatar")
      .attach("file", Buffer.from("GIF89a"), { filename: "a.gif", contentType: "image/gif" })
      .expect(400);
    expect(gif.body.error.code).toBe("UNSUPPORTED_IMAGE");
    const fake = await a
      .post("/api/v1/me/avatar")
      .attach("file", Buffer.from("not really"), { filename: "a.png", contentType: "image/png" })
      .expect(400);
    expect(fake.body.error.code).toBe("INVALID_IMAGE");
    const huge = await a
      .post("/api/v1/me/avatar")
      .attach("file", Buffer.alloc(6 * 1024 * 1024), {
        filename: "big.png",
        contentType: "image/png",
      })
      .expect(413);
    expect(huge.body.error.code).toBe("PAYLOAD_TOO_LARGE");
    await a.post("/api/v1/me/avatar").expect(400); // no file
  });

  it("soft-deletes the account", async () => {
    const { a, email, me } = await signedIn();
    const wrong = await a
      .delete("/api/v1/me")
      .send({ password: "nope", confirm: "DELETE" })
      .expect(400);
    expect(wrong.body.error.code).toBe("WRONG_PASSWORD");
    await a.delete("/api/v1/me").send({ password: "password 123" }).expect(400); // missing confirm

    await a.delete("/api/v1/me").send({ password: "password 123", confirm: "DELETE" }).expect(204);
    await a.get("/api/v1/me").expect(401);
    await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email, password: "password 123" })
      .expect(401);

    // Row kept (history), hidden from soft-delete-aware reads, email stays reserved.
    expect(await prisma.db.user.findUnique({ where: { id: me.id } })).toBeNull();
    expect((await prisma.user.findUnique({ where: { id: me.id } }))?.deletedAt).toBeInstanceOf(
      Date,
    );
    const again = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({ email, password: "password 123", fullName: "Again" })
      .expect(409);
    expect(again.body.error.code).toBe("EMAIL_TAKEN");
  });
});

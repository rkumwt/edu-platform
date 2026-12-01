import { type INestApplication } from "@nestjs/common";
import request from "supertest";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { createTestApp } from "./create-app.js";
import { cookieValue, resetDatabase, tokenFromEmail, uniqueEmail } from "./helpers.js";

const PASSWORD = "correct horse battery";

describe("Auth flows (e2e)", () => {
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

  const agent = () => request.agent(app.getHttpServer());

  async function register(email = uniqueEmail(), extra: Record<string, unknown> = {}) {
    const a = agent();
    const res = await a
      .post("/api/v1/auth/register")
      .send({ email, password: PASSWORD, fullName: "Asha Sharma", ...extra })
      .expect(201);
    return { a, res, email };
  }

  it("register → verify → logout → login → refresh → logout", async () => {
    const { a, res, email } = await register();
    const me = res.body.data;
    expect(me).toMatchObject({ email, emailVerified: false, hasPassword: true, userType: "user" });
    expect(me.publicId).toMatch(/^RPX-\d{6}$/);
    expect(me.referralCode).toMatch(/^ASHA[2-9A-Z]{2}$/);
    expect(me.profile.username).toMatch(/^asha\d{4}$/);

    // httpOnly cookies, refresh cookie scoped to auth routes only
    const setCookie = res.headers["set-cookie"] as unknown as string[];
    expect(setCookie.find((c) => c.startsWith("access_token="))).toMatch(/HttpOnly/i);
    expect(setCookie.find((c) => c.startsWith("refresh_token="))).toMatch(/Path=\/api\/v1\/auth/);
    expect(setCookie.join(";")).toMatch(/SameSite=Lax/i);
    expect(setCookie.find((c) => c.startsWith("has_session=1"))).toMatch(/Path=\/;/);

    // verify with the link from the real email
    const token = await tokenFromEmail(email, "Verify");
    await a.post("/api/v1/auth/verify-email").send({ token }).expect(200);
    expect((await a.get("/api/v1/me").expect(200)).body.data.emailVerified).toBe(true);
    const reused = await a.post("/api/v1/auth/verify-email").send({ token }).expect(400);
    expect(reused.body.error.code).toBe("INVALID_TOKEN");

    await a.post("/api/v1/auth/logout").expect(204);
    await a.get("/api/v1/me").expect(401);

    const bad = await a
      .post("/api/v1/auth/login")
      .send({ email, password: "wrong password" })
      .expect(401);
    expect(bad.body.error.code).toBe("INVALID_CREDENTIALS");
    await a
      .post("/api/v1/auth/login")
      .send({ email: email.toUpperCase(), password: PASSWORD })
      .expect(200);

    const refreshed = await a.post("/api/v1/auth/refresh").expect(200);
    expect(refreshed.body.data.expiresInSec).toBe(900);
    expect(cookieValue(refreshed.headers["set-cookie"], "access_token")).toBeTruthy();
    await a.get("/api/v1/me").expect(200);

    const out = await a.post("/api/v1/auth/logout").expect(204);
    expect((out.headers["set-cookie"] as unknown as string[]).join(";")).toMatch(/has_session=;/);
    await a.post("/api/v1/auth/refresh").expect(401);
  });

  it("gives the same answer for unknown email and wrong password", async () => {
    const res = await agent()
      .post("/api/v1/auth/login")
      .send({ email: uniqueEmail("ghost"), password: PASSWORD })
      .expect(401);
    expect(res.body.error).toMatchObject({
      code: "INVALID_CREDENTIALS",
      message: "Incorrect email or password",
    });
  });

  it("rejects duplicate emails and invalid input", async () => {
    const { email } = await register();
    const dup = await agent()
      .post("/api/v1/auth/register")
      .send({ email: ` ${email.toUpperCase()} `, password: PASSWORD, fullName: "Asha" })
      .expect(409);
    expect(dup.body.error.code).toBe("EMAIL_TAKEN");
    const invalid = await agent()
      .post("/api/v1/auth/register")
      .send({ email: "nope", password: "short", fullName: "A" })
      .expect(400);
    expect(invalid.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("detects refresh-token reuse and revokes the session", async () => {
    const { a, res } = await register();
    const original = cookieValue(res.headers["set-cookie"], "refresh_token")!;

    await a.post("/api/v1/auth/refresh").expect(200); // rotates `original`

    // Replaying right away looks like two tabs racing: refused, session kept.
    const race = await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .set("Cookie", `refresh_token=${original}`)
      .expect(401);
    expect(race.body.error.code).toBe("REFRESH_RACE");
    await a.get("/api/v1/me").expect(200);

    // Replaying later means a stolen copy: the whole session is revoked.
    await prisma.refreshToken.updateMany({
      where: { rotatedAt: { not: null } },
      data: { rotatedAt: new Date(Date.now() - 60_000) },
    });
    const reuse = await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .set("Cookie", `refresh_token=${original}`)
      .expect(401);
    expect(reuse.body.error.code).toBe("SESSION_REVOKED");
    await a.get("/api/v1/me").expect(401); // even the still-unexpired access token
    await a.post("/api/v1/auth/refresh").expect(401);
  });

  it("lists sessions, revokes one, and logs out everywhere", async () => {
    const { a: phone, email } = await register();
    const laptop = agent();
    await laptop
      .post("/api/v1/auth/login")
      .set("User-Agent", "Laptop/1.0")
      .send({ email, password: PASSWORD })
      .expect(200);

    const sessions = (await laptop.get("/api/v1/auth/sessions").expect(200)).body.data;
    expect(sessions).toHaveLength(2);
    const current = sessions.find((s: { current: boolean }) => s.current);
    expect(current.userAgent).toBe("Laptop/1.0");
    const other = sessions.find((s: { current: boolean }) => !s.current);

    await laptop.delete(`/api/v1/auth/sessions/${other.id}`).expect(204);
    await phone.get("/api/v1/me").expect(401);
    await laptop.get("/api/v1/me").expect(200);

    await laptop.post("/api/v1/auth/logout-all").expect(204);
    await laptop.get("/api/v1/me").expect(401);
  });

  it("forgot → reset password signs out every device", async () => {
    const { a, email } = await register();
    await agent().post("/api/v1/auth/forgot-password").send({ email }).expect(202);
    // Unknown emails get the same response.
    await agent()
      .post("/api/v1/auth/forgot-password")
      .send({ email: uniqueEmail("nobody") })
      .expect(202);

    const token = await tokenFromEmail(email, "Reset");
    await agent()
      .post("/api/v1/auth/reset-password")
      .send({ token, password: "a brand new password" })
      .expect(200);
    await a.get("/api/v1/me").expect(401);
    await agent().post("/api/v1/auth/login").send({ email, password: PASSWORD }).expect(401);
    const back = await agent()
      .post("/api/v1/auth/login")
      .send({ email, password: "a brand new password" })
      .expect(200);
    expect(back.body.data.emailVerified).toBe(true); // reset link proved inbox access
    await agent()
      .post("/api/v1/auth/reset-password")
      .send({ token, password: "another password" })
      .expect(400);
  });

  it("change password keeps this device and signs out others", async () => {
    const { a: here, email } = await register();
    const there = agent();
    await there.post("/api/v1/auth/login").send({ email, password: PASSWORD }).expect(200);

    const wrong = await here
      .post("/api/v1/auth/password/change")
      .send({ currentPassword: "nope", newPassword: "new password 1" })
      .expect(400);
    expect(wrong.body.error.code).toBe("WRONG_PASSWORD");
    await here
      .post("/api/v1/auth/password/change")
      .send({ currentPassword: PASSWORD, newPassword: "new password 1" })
      .expect(200);
    await here.get("/api/v1/me").expect(200);
    await there.get("/api/v1/me").expect(401);

    const again = await here
      .post("/api/v1/auth/password/set")
      .send({ password: "whatever 123" })
      .expect(409);
    expect(again.body.error.code).toBe("PASSWORD_ALREADY_SET");
  });

  it("stores the referral code and links the referrer", async () => {
    const { res: referrer } = await register();
    const code = referrer.body.data.referralCode as string;
    const { res } = await register(uniqueEmail(), { referralCode: code.toLowerCase() });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(user.signupReferralCode).toBe(code);
    expect(user.referredByUserId).toBe(referrer.body.data.id);

    // Unknown codes are stored (could be an affiliate code, Phase 7) but link nobody.
    const { res: other } = await register(uniqueEmail(), { referralCode: "NOSUCH99" });
    const otherUser = await prisma.user.findUniqueOrThrow({ where: { id: other.body.data.id } });
    expect(otherUser).toMatchObject({ signupReferralCode: "NOSUCH99", referredByUserId: null });
  });

  it("requires authentication by default", async () => {
    const res = await agent().get("/api/v1/me").expect(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
    await agent().get("/api/v1/me").set("Cookie", "access_token=garbage").expect(401);
    await agent().get("/api/v1/exams").expect(200);
  });

  it("accepts a Bearer access token too", async () => {
    const { res } = await register();
    const access = cookieValue(res.headers["set-cookie"], "access_token")!;
    await request(app.getHttpServer())
      .get("/api/v1/me")
      .set("Authorization", `Bearer ${access}`)
      .expect(200);
  });

  it("blocks disabled accounts immediately", async () => {
    const { a, res, email } = await register();
    await prisma.user.update({ where: { id: res.body.data.id }, data: { isActive: false } });
    await a.get("/api/v1/me").expect(401);
    const login = await agent()
      .post("/api/v1/auth/login")
      .send({ email, password: PASSWORD })
      .expect(403);
    expect(login.body.error.code).toBe("ACCOUNT_DISABLED");
  });
});

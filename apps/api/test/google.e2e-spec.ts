import { type INestApplication } from "@nestjs/common";
import request from "supertest";
import { GoogleStrategy } from "../src/modules/auth/google/google.strategy.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { createTestApp } from "./create-app.js";
import { FakeGoogleStrategy, fakeGoogleAccounts } from "./fake-google.strategy.js";
import { resetDatabase, uniqueEmail } from "./helpers.js";

type Agent = ReturnType<typeof request.agent>;

describe("Google sign-in (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let n = 0;

  beforeAll(async () => {
    app = await createTestApp([], (b) =>
      b.overrideProvider(GoogleStrategy).useClass(FakeGoogleStrategy),
    );
    prisma = app.get(PrismaService);
    await resetDatabase(app);
  });

  afterAll(async () => {
    await app.close();
  });

  function googleAccount(email: string, emailVerified = true) {
    const code = `code-${++n}`;
    fakeGoogleAccounts.set(code, {
      providerAccountId: `google-sub-${n}`,
      email,
      emailVerified,
      fullName: "Ravi Meena",
    });
    return code;
  }

  /** Runs the browser round trip: our /auth/google → "Google" → our callback. */
  async function googleFlow(agent: Agent, code: string, query = "") {
    const start = await agent.get(`/api/v1/auth/google${query}`).expect(302);
    const state = new URL(start.headers.location!).searchParams.get("state")!;
    return agent
      .get(`/api/v1/auth/google/callback?code=${code}&state=${encodeURIComponent(state)}`)
      .expect(302);
  }

  it("creates a verified account on first sign-in, applying the referral code", async () => {
    const referrerAgent = request.agent(app.getHttpServer());
    const referrer = await referrerAgent
      .post("/api/v1/auth/register")
      .send({ email: uniqueEmail("ref"), password: "password 123", fullName: "Referrer" })
      .expect(201);
    const code = referrer.body.data.referralCode as string;

    const agent = request.agent(app.getHttpServer());
    const email = uniqueEmail("g-new");
    const done = await googleFlow(
      agent,
      googleAccount(email),
      `?ref=${code}&redirect=/hi/dashboard`,
    );
    expect(done.headers.location).toBe("http://web.test/hi/dashboard?welcome=1");

    const me = (await agent.get("/api/v1/me").expect(200)).body.data;
    expect(me).toMatchObject({
      email,
      emailVerified: true,
      hasPassword: false,
      linkedProviders: ["google"],
    });
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.referredByUserId).toBe(referrer.body.data.id);

    // Second sign-in: same account, no "welcome".
    const again = await googleFlow(
      request.agent(app.getHttpServer()),
      [...fakeGoogleAccounts].find(([, v]) => v.email === email)![0],
    );
    expect(again.headers.location).toBe("http://web.test/en/dashboard");
    expect(await prisma.user.count({ where: { email } })).toBe(1);
  });

  it("links to an existing password account with the same verified email", async () => {
    const email = uniqueEmail("g-link");
    const pwAgent = request.agent(app.getHttpServer());
    await pwAgent
      .post("/api/v1/auth/register")
      .send({ email, password: "password 123", fullName: "Ravi" })
      .expect(201);

    const agent = request.agent(app.getHttpServer());
    const done = await googleFlow(agent, googleAccount(email.toUpperCase()));
    expect(done.headers.location).toBe("http://web.test/en/dashboard");

    const me = (await agent.get("/api/v1/me").expect(200)).body.data;
    expect(me).toMatchObject({
      email,
      hasPassword: true,
      emailVerified: true,
      linkedProviders: ["google"],
    });
    expect(await prisma.user.count({ where: { email } })).toBe(1);
  });

  it("refuses to link or create from an unverified Google email", async () => {
    const email = uniqueEmail("g-unverified");
    await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({ email, password: "password 123", fullName: "Victim" })
      .expect(201);
    const done = await googleFlow(request.agent(app.getHttpServer()), googleAccount(email, false));
    expect(done.headers.location).toBe("http://web.test/en/login?error=GOOGLE_EMAIL_UNVERIFIED");
    expect(await prisma.oAuthAccount.count({ where: { email } })).toBe(0);
  });

  it("rejects a callback without the matching nonce cookie (login CSRF)", async () => {
    const attacker = request.agent(app.getHttpServer());
    const start = await attacker.get("/api/v1/auth/google").expect(302);
    const state = new URL(start.headers.location!).searchParams.get("state")!;
    // Victim's browser (no nonce cookie) is sent to the attacker's callback URL.
    const res = await request(app.getHttpServer())
      .get(
        `/api/v1/auth/google/callback?code=${googleAccount(uniqueEmail("csrf"))}&state=${encodeURIComponent(state)}`,
      )
      .expect(302);
    expect(res.headers.location).toBe("http://web.test/en/login?error=OAUTH_STATE_INVALID");
  });

  it("redirects back with an error when the user cancels", async () => {
    const res = await googleFlow(request.agent(app.getHttpServer()), "unknown-code");
    expect(res.headers.location).toBe("http://web.test/en/login?error=GOOGLE_FAILED");
  });

  it("ignores off-site redirect targets", async () => {
    const res = await googleFlow(
      request.agent(app.getHttpServer()),
      googleAccount(uniqueEmail("g-redirect")),
      "?redirect=https://evil.example/steal",
    );
    expect(res.headers.location).toBe("http://web.test/en/dashboard?welcome=1");
  });

  it("connects and disconnects Google from settings", async () => {
    const agent = request.agent(app.getHttpServer());
    const email = uniqueEmail("g-settings");
    await agent
      .post("/api/v1/auth/register")
      .send({ email, password: "password 123", fullName: "Neha" })
      .expect(201);

    // Linking works even when the Google email differs from the account email.
    const linked = await googleFlow(
      agent,
      googleAccount(uniqueEmail("other-gmail")),
      "?mode=link&redirect=/en/settings",
    );
    expect(linked.headers.location).toBe("http://web.test/en/settings?linked=google");
    expect((await agent.get("/api/v1/me")).body.data.linkedProviders).toEqual(["google"]);

    await agent.delete("/api/v1/auth/google").expect(204);
    expect((await agent.get("/api/v1/me")).body.data.linkedProviders).toEqual([]);
  });

  it("won't disconnect Google from an account without a password", async () => {
    const agent = request.agent(app.getHttpServer());
    await googleFlow(agent, googleAccount(uniqueEmail("g-only")));
    const res = await agent.delete("/api/v1/auth/google").expect(400);
    expect(res.body.error.code).toBe("SET_PASSWORD_FIRST");

    await agent.post("/api/v1/auth/password/set").send({ password: "now i have one" }).expect(200);
    await agent.delete("/api/v1/auth/google").expect(204);
  });

  it("won't link a Google account already used by someone else", async () => {
    const code = googleAccount(uniqueEmail("g-taken"));
    await googleFlow(request.agent(app.getHttpServer()), code);

    const other = request.agent(app.getHttpServer());
    await other
      .post("/api/v1/auth/register")
      .send({ email: uniqueEmail("g-thief"), password: "password 123", fullName: "Xavier" })
      .expect(201);
    const res = await googleFlow(other, code, "?mode=link&redirect=/en/settings");
    expect(res.headers.location).toBe("http://web.test/en/settings?error=GOOGLE_IN_USE");
  });
});

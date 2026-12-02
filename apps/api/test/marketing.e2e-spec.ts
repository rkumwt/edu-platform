import { type INestApplication } from "@nestjs/common";
import request from "supertest";
import { E2E_THROTTLE_HEADER } from "../src/app.module.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { acceptInvite, bootstrapSuperAdmin, inviteAs, type TestAdmin } from "./admin-helpers.js";
import { createTestApp } from "./create-app.js";
import { resetDatabase, uniqueEmail } from "./helpers.js";

const MAILPIT_API = "http://localhost:8025/api/v1";

async function findMail(subjectIncludes: string, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await fetch(
      `${MAILPIT_API}/search?query=${encodeURIComponent(`subject:"${subjectIncludes}"`)}`,
    );
    const { messages } = (await res.json()) as { messages: { ID: string }[] };
    if (messages[0])
      return (await (await fetch(`${MAILPIT_API}/message/${messages[0].ID}`)).json()) as {
        To: { Address: string }[];
        ReplyTo: { Address: string }[];
        HTML: string;
      };
    await new Promise((r) => setTimeout(r, 200));
  }
  return null;
}

describe("Marketing: exam pages and contact form (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let root: TestAdmin;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await resetDatabase(app);
    root = await bootstrapSuperAdmin(app);
  });
  afterAll(() => app.close());

  it("serves seeded exam content publicly and lets content managers edit it", async () => {
    const list = await http().get("/api/v1/exams").expect(200);
    expect(list.body.data[0].summary).toEqual(expect.any(String));

    const page = await http().get("/api/v1/content/exams/rpsc-programmer").expect(200);
    expect(page.body.data.pattern.length).toBeGreaterThan(0);
    expect(page.body.data.faqs[0]).toEqual(
      expect.objectContaining({ q: expect.any(String), aHi: expect.any(String) }),
    );

    const exam = await prisma.exam.findUniqueOrThrow({ where: { slug: "rpsc-programmer" } });
    const body = {
      summary: "New <b>summary</b>",
      summaryHi: "नया सारांश",
      pattern: [{ label: "Duration", labelHi: "अवधि", value: "2 hours", valueHi: "2 घंटे" }],
      faqs: [{ q: "Q?", qHi: "प्र?", a: "A.", aHi: "उ." }],
    };
    // Support can't, Content Manager can
    const support = await acceptInvite(
      app,
      await inviteAs(root, uniqueEmail("sup"), "Support", app),
    );
    await support.agent.put(`/api/v1/admin/exams/${exam.id}/content`).send(body).expect(403);
    const cm = await acceptInvite(
      app,
      await inviteAs(root, uniqueEmail("cm"), "Content Manager", app),
    );
    await cm.agent
      .put(`/api/v1/admin/exams/${exam.id}/content`)
      .send({ ...body, pattern: [{ label: "" }] })
      .expect(400);
    const saved = await cm.agent
      .put(`/api/v1/admin/exams/${exam.id}/content`)
      .send(body)
      .expect(200);
    expect(saved.body.data.pattern).toEqual(body.pattern);
    const fresh = await http().get("/api/v1/content/exams/rpsc-programmer").expect(200);
    expect(fresh.body.data).toEqual(
      expect.objectContaining({ summary: body.summary, faqs: body.faqs }),
    );

    // Malformed JSON already in the DB is dropped, not served
    await prisma.exam.update({
      where: { id: exam.id },
      data: { faqs: [{ q: "only q" }, body.faqs[0]!] },
    });
    const cleaned = await http().get("/api/v1/content/exams/rpsc-programmer").expect(200);
    expect(cleaned.body.data.faqs).toEqual(body.faqs);

    const audit = await prisma.auditLog.findFirst({
      where: { action: "exam.content_update", entityId: exam.id },
    });
    expect(audit).not.toBeNull();
  });

  it("emails contact messages to the support inbox with reply-to, escaping HTML", async () => {
    const name = `Asha ${Date.now()}`;
    const email = uniqueEmail("contact");
    await http()
      .post("/api/v1/public/contact")
      .send({
        name,
        email,
        topic: "payment",
        message: "Paid but <script>alert(1)</script> no plan yet.",
      })
      .expect(202);
    const mail = await findMail(name);
    expect(mail).not.toBeNull();
    expect(mail!.To[0]!.Address).toBe("support@localhost");
    expect(mail!.ReplyTo[0]!.Address).toBe(email);
    expect(mail!.HTML).toContain("&lt;script&gt;");
    expect(mail!.HTML).not.toContain("<script>");
  });

  it("validates input, swallows honeypot hits and rate-limits", async () => {
    await http()
      .post("/api/v1/public/contact")
      .send({ name: "A", email: "bad", topic: "sales", message: "short" })
      .expect(400);

    const bot = `Bot ${Date.now()}`;
    await http()
      .post("/api/v1/public/contact")
      .send({
        name: bot,
        email: uniqueEmail("bot"),
        topic: "other",
        message: "Buy cheap followers now!!",
        website: "http://spam.example",
      })
      .expect(202);
    expect(await findMail(bot, 1500)).toBeNull();

    const send = () =>
      http()
        .post("/api/v1/public/contact")
        .set(E2E_THROTTLE_HEADER, "on")
        .send({
          name: "Rate",
          email: uniqueEmail("rate"),
          topic: "general",
          message: "x".repeat(20),
        });
    for (let i = 0; i < 5; i++) await send().expect(202);
    await send().expect(429);
  });
});

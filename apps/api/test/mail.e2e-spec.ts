import { type INestApplication } from "@nestjs/common";
import { QueueEvents } from "bullmq";
import { MailService } from "../src/mail/mail.service.js";
import { QUEUES } from "../src/redis/queue.module.js";
import { createTestApp } from "./create-app.js";

const MAILPIT_API = "http://localhost:8025/api/v1";

/** Full path: MailService → BullMQ queue → worker → SMTP → Mailpit. */
describe("Mail queue → Mailpit (e2e)", () => {
  let app: INestApplication;
  let events: QueueEvents;

  beforeAll(async () => {
    app = await createTestApp();
    events = new QueueEvents(QUEUES.MAIL, {
      connection: { url: process.env.REDIS_URL! },
      prefix: "edu",
    });
    await events.waitUntilReady();
  });

  afterAll(async () => {
    await events.close();
    await app.close();
  });

  it("delivers a queued email", async () => {
    const to = `e2e-${Date.now()}@example.test`;
    const job = await app.get(MailService).enqueue({
      to,
      subject: "e2e mail check",
      html: "<p>Hello from the <b>mail queue</b></p>",
    });
    await job.waitUntilFinished(events, 15_000);

    const res = await fetch(`${MAILPIT_API}/search?query=${encodeURIComponent(`to:${to}`)}`);
    const body = (await res.json()) as { messages: { Subject: string }[] };
    expect(body.messages.map((m) => m.Subject)).toContain("e2e mail check");
  });
});

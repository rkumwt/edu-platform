import { type INestApplication } from "@nestjs/common";
import request from "supertest";
import { AttemptsService } from "../src/modules/content/attempts/attempts.service.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { acceptInvite, bootstrapSuperAdmin, inviteAs, type TestAdmin } from "./admin-helpers.js";
import { createTestApp } from "./create-app.js";
import { resetDatabase, uniqueEmail } from "./helpers.js";

type Agent = ReturnType<typeof request.agent>;
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

describe("Content & tests (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let root: TestAdmin;
  let cm: TestAdmin;
  let examId: string;
  let otherExamId: string;
  let subjectId: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await resetDatabase(app);
    examId = (await prisma.exam.findUniqueOrThrow({ where: { slug: "rpsc-acp" } })).id;
    otherExamId = (
      await prisma.exam.findUniqueOrThrow({ where: { slug: "doit-informatics-assistant" } })
    ).id;
    root = await bootstrapSuperAdmin(app);
    cm = await acceptInvite(
      app,
      await inviteAs(root, uniqueEmail("cm"), "Content Manager", app, [examId]),
      "Content Person",
    );
    subjectId = (
      await cm.agent
        .post("/api/v1/admin/content/subjects")
        .send({ examId, name: "Operating Systems", nameHi: "ऑपरेटिंग सिस्टम", slug: "os" })
        .expect(201)
    ).body.data.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const question = (text: string, correct = "B") => ({
    examId,
    subjectId,
    language: "en",
    text,
    options: [
      { key: "A", text: "one" },
      { key: "B", text: "two" },
      { key: "C", text: "three" },
      { key: "D", text: "four" },
    ],
    correctOption: correct,
    explanation: "Because.",
  });

  async function student(): Promise<Agent> {
    const a = request.agent(app.getHttpServer());
    await a
      .post("/api/v1/auth/register")
      .send({ email: uniqueEmail("stu"), password: "student pass 1", fullName: "Test Student" })
      .expect(201);
    return a;
  }

  /** CM authors N questions + a test; the Super Admin publishes everything. */
  async function publishedTest(n: number, opts: Record<string, unknown> = {}) {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      const q = (
        await cm.agent
          .post("/api/v1/admin/content/questions")
          .send(question(`Question number ${i + 1}?`, "ABCD"[i % 4]))
          .expect(201)
      ).body.data;
      await root.agent
        .post(`/api/v1/admin/content/questions/${q.id}/workflow`)
        .send({ action: "publish" })
        .expect(200);
      ids.push(q.id);
    }
    const test = (
      await cm.agent
        .post("/api/v1/admin/content/tests")
        .send({
          examId,
          title: `Test ${Date.now()}`,
          durationMin: 30,
          negativeMarks: 0.25,
          isFree: true,
          ...opts,
        })
        .expect(201)
    ).body.data;
    await cm.agent
      .put(`/api/v1/admin/content/tests/${test.id}/questions`)
      .send({ questionIds: ids })
      .expect(200);
    await root.agent
      .post(`/api/v1/admin/content/tests/${test.id}/workflow`)
      .send({ action: "publish" })
      .expect(200);
    return { testId: test.id as string, questionIds: ids };
  }

  describe("workflow", () => {
    it("Content Manager drafts and submits; only a publisher publishes", async () => {
      const q = (
        await cm.agent
          .post("/api/v1/admin/content/questions")
          .send(question("What is a process control block?"))
          .expect(201)
      ).body.data;
      expect(q.status).toBe("draft");
      await cm.agent
        .post(`/api/v1/admin/content/questions/${q.id}/workflow`)
        .send({ action: "submit" })
        .expect(200);
      const denied = await cm.agent
        .post(`/api/v1/admin/content/questions/${q.id}/workflow`)
        .send({ action: "publish" })
        .expect(403);
      expect(denied.body.error.code).toBe("MISSING_PERMISSION");

      const noNote = await root.agent
        .post(`/api/v1/admin/content/questions/${q.id}/workflow`)
        .send({ action: "reject" })
        .expect(400);
      expect(noNote.body.error.code).toBe("NOTE_REQUIRED");
      await root.agent
        .post(`/api/v1/admin/content/questions/${q.id}/workflow`)
        .send({ action: "reject", note: "Add an explanation" })
        .expect(200);
      expect(
        (await cm.agent.get(`/api/v1/admin/content/questions/${q.id}`)).body.data,
      ).toMatchObject({ status: "draft", reviewNote: "Add an explanation" });

      await cm.agent
        .post(`/api/v1/admin/content/questions/${q.id}/workflow`)
        .send({ action: "submit" })
        .expect(200);
      await root.agent
        .post(`/api/v1/admin/content/questions/${q.id}/workflow`)
        .send({ action: "publish" })
        .expect(200);
      const edit = await cm.agent
        .patch(`/api/v1/admin/content/questions/${q.id}`)
        .send({ text: "Edited after publishing?" })
        .expect(409);
      expect(edit.body.error.code).toBe("UNPUBLISH_FIRST");

      const log = (
        await root.agent.get(`/api/v1/admin/audit-logs?entityType=question&entityId=${q.id}`)
      ).body.data.map((e: { action: string }) => e.action);
      expect(log).toEqual([
        "question.publish",
        "question.submit",
        "question.reject",
        "question.submit",
        "question.create",
      ]);
    });

    it("editing something in review sends it back to draft", async () => {
      const n = (
        await cm.agent
          .post("/api/v1/admin/content/notes")
          .send({ examId, subjectId, title: "Paging", language: "en", bodyHtml: "<p>x</p>" })
          .expect(201)
      ).body.data;
      await cm.agent
        .post(`/api/v1/admin/content/notes/${n.id}/workflow`)
        .send({ action: "submit" })
        .expect(200);
      const edited = (
        await cm.agent
          .patch(`/api/v1/admin/content/notes/${n.id}`)
          .send({ title: "Paging and segmentation" })
          .expect(200)
      ).body.data;
      expect(edited.status).toBe("draft");
    });

    it("notes are sanitised on save", async () => {
      const n = (
        await cm.agent
          .post("/api/v1/admin/content/notes")
          .send({
            examId,
            subjectId,
            title: "Threads",
            language: "en",
            bodyHtml: '<p onclick="x()">Hi<script>alert(1)</script></p>',
          })
          .expect(201)
      ).body.data;
      expect(n.bodyHtml).toBe("<p>Hi</p>");
    });

    it("exam scopes keep a Content Manager inside their exam", async () => {
      const res = await cm.agent
        .post("/api/v1/admin/content/questions")
        .send({ ...question("Out of scope?"), examId: otherExamId })
        .expect(403);
      expect(res.body.error.code).toBe("EXAM_OUT_OF_SCOPE");
      const foreign = (
        await root.agent
          .post("/api/v1/admin/content/subjects")
          .send({ examId: otherExamId, name: "Office Tools", nameHi: "ऑफिस", slug: "office" })
          .expect(201)
      ).body.data;
      await cm.agent
        .patch(`/api/v1/admin/content/subjects/${foreign.id}`)
        .send({ name: "Mine now" })
        .expect(403);
      const list = (await cm.agent.get("/api/v1/admin/content/subjects")).body.data;
      expect(list.every((s: { examId: string }) => s.examId === examId)).toBe(true);
    });

    it("a test can't go live with unpublished questions", async () => {
      const q = (
        await cm.agent
          .post("/api/v1/admin/content/questions")
          .send(question("Draft question in a test?"))
          .expect(201)
      ).body.data;
      const t = (
        await cm.agent
          .post("/api/v1/admin/content/tests")
          .send({ examId, title: "Half-done test", durationMin: 10 })
          .expect(201)
      ).body.data;
      expect(
        (
          await root.agent
            .post(`/api/v1/admin/content/tests/${t.id}/workflow`)
            .send({ action: "publish" })
            .expect(409)
        ).body.error.code,
      ).toBe("TEST_EMPTY");
      await cm.agent
        .put(`/api/v1/admin/content/tests/${t.id}/questions`)
        .send({ questionIds: [q.id] })
        .expect(200);
      expect(
        (
          await root.agent
            .post(`/api/v1/admin/content/tests/${t.id}/workflow`)
            .send({ action: "publish" })
            .expect(409)
        ).body.error.code,
      ).toBe("QUESTIONS_NOT_PUBLISHED");
    });
  });

  describe("bulk import and PDFs", () => {
    it("validates the whole file, then imports all rows as drafts", async () => {
      await cm.agent
        .post("/api/v1/admin/content/subjects/topics")
        .send({ subjectId, name: "Scheduling", nameHi: "शेड्यूलिंग", slug: "scheduling" })
        .expect(201);
      const good =
        "subject,topic,question,option_a,option_b,option_c,correct,difficulty\nos,scheduling,Which scheduler picks the next ready process?,Long-term,Short-term,Medium-term,B,easy\nos,,What does a semaphore protect?,A critical section,The BIOS,A printer driver,A,medium\n";
      const bad =
        "subject,question,option_a,option_b,correct\nos,Fine question here?,a,b,Z\nnope,Another fine question?,a,b,A\n";

      const dry = (
        await cm.agent
          .post(`/api/v1/admin/content/questions/import?examId=${examId}&dryRun=true`)
          .attach("file", Buffer.from(good), "q.csv")
          .expect(200)
      ).body.data;
      expect(dry).toMatchObject({ total: 2, valid: 2, errors: [], imported: 0 });

      const failed = (
        await cm.agent
          .post(`/api/v1/admin/content/questions/import?examId=${examId}&dryRun=false`)
          .attach("file", Buffer.from(bad), "q.csv")
          .expect(200)
      ).body.data;
      expect(failed.imported).toBe(0);
      expect(failed.errors.map((e: { row: number }) => e.row)).toEqual([2, 3]);

      const before = await prisma.question.count({ where: { examId } });
      const done = (
        await cm.agent
          .post(`/api/v1/admin/content/questions/import?examId=${examId}&dryRun=false`)
          .attach("file", Buffer.from(good), "q.csv")
          .expect(200)
      ).body.data;
      expect(done.imported).toBe(2);
      expect(
        await prisma.question.count({ where: { examId, status: "draft" } }),
      ).toBeGreaterThanOrEqual(2);
      expect(await prisma.question.count({ where: { examId } })).toBe(before + 2);
    });

    it("accepts only real PDFs and serves them through signed URLs", async () => {
      const fake = await cm.agent
        .post("/api/v1/admin/content/files")
        .field("examId", examId)
        .field("title", "Not a PDF")
        .field("language", "en")
        .attach("file", Buffer.from("hello"), "x.pdf")
        .expect(400);
      expect(fake.body.error.code).toBe("NOT_A_PDF");

      const file = (
        await cm.agent
          .post("/api/v1/admin/content/files")
          .field("examId", examId)
          .field("title", "OS short notes")
          .field("language", "en")
          .field("isFree", "true")
          .attach("file", PDF, "os.pdf")
          .expect(201)
      ).body.data;
      // Not visible to students until published
      const s = await student();
      await s.get(`/api/v1/content/files/${file.id}/url`).expect(404);
      await root.agent
        .post(`/api/v1/admin/content/files/${file.id}/workflow`)
        .send({ action: "publish" })
        .expect(200);

      const { url } = (await s.get(`/api/v1/content/files/${file.id}/url`).expect(200)).body.data;
      const u = new URL(url);
      const pdf = await request(app.getHttpServer())
        .get(u.pathname + u.search)
        .expect(200);
      expect(pdf.headers["content-type"]).toBe("application/pdf");
      await request(app.getHttpServer()).get(u.pathname).expect(403); // no signature, no file
    });
  });

  describe("taking tests", () => {
    it("never sends answers while running, resumes, autosaves, scores with negative marks", async () => {
      const { testId, questionIds } = await publishedTest(4); // answers: A, B, C, D
      const s = await student();
      const attempt = (await s.post(`/api/v1/tests/${testId}/attempts`).expect(200)).body.data;
      expect(attempt).toMatchObject({ attemptNo: 1, isRanked: true, status: "in_progress" });
      expect(JSON.stringify(attempt.questions)).not.toMatch(/correctOption|explanation|Because/);

      // Starting again resumes the same attempt
      expect((await s.post(`/api/v1/tests/${testId}/attempts`).expect(200)).body.data.id).toBe(
        attempt.id,
      );

      await s
        .put(`/api/v1/attempts/${attempt.id}/answers`)
        .send({ answers: { [questionIds[0]!]: "A", [questionIds[1]!]: "A" } })
        .expect(200);
      await s
        .put(`/api/v1/attempts/${attempt.id}/answers`)
        .send({ answers: { [questionIds[2]!]: "C" } })
        .expect(200);
      expect((await s.get(`/api/v1/attempts/${attempt.id}`)).body.data.answers).toEqual({
        [questionIds[0]!]: "A",
        [questionIds[1]!]: "A",
        [questionIds[2]!]: "C",
      });

      await s.get(`/api/v1/attempts/${attempt.id}/result`).expect(409);
      const result = (await s.post(`/api/v1/attempts/${attempt.id}/submit`).send({}).expect(200))
        .body.data;
      expect(result).toMatchObject({
        score: 1.75,
        maxScore: 4,
        correct: 2,
        wrong: 1,
        unanswered: 1,
        isRanked: true,
        autoSubmitted: false,
      });
      expect(result.rank).toMatchObject({ rank: 1, total: 1 });
      expect(result.questions[1]).toMatchObject({
        chosen: "A",
        correctOption: "B",
        isCorrect: false,
        explanation: "Because.",
      });

      // Can't change answers after submitting
      expect(
        (
          await s
            .put(`/api/v1/attempts/${attempt.id}/answers`)
            .send({ answers: { [questionIds[3]!]: "D" } })
            .expect(409)
        ).body.error.code,
      ).toBe("ATTEMPT_CLOSED");
      // Someone else can't see it
      const other = await student();
      await other.get(`/api/v1/attempts/${attempt.id}/result`).expect(404);
    });

    it("ranks first attempts by score then time; retakes are practice", async () => {
      const { testId, questionIds } = await publishedTest(2); // A, B
      const run = async (a: Agent, answers: Record<string, string>) => {
        const att = (await a.post(`/api/v1/tests/${testId}/attempts`).expect(200)).body.data;
        return (await a.post(`/api/v1/attempts/${att.id}/submit`).send({ answers }).expect(200))
          .body.data;
      };
      const [top, mid, low] = [await student(), await student(), await student()];
      await run(top, { [questionIds[0]!]: "A", [questionIds[1]!]: "B" });
      await run(mid, { [questionIds[0]!]: "A" });
      const lowResult = await run(low, { [questionIds[0]!]: "C" });
      expect(lowResult.rank).toMatchObject({ rank: 3, total: 3, percentile: 0 });

      const retake = await run(low, { [questionIds[0]!]: "A", [questionIds[1]!]: "B" });
      expect(retake).toMatchObject({ attemptNo: 2, isRanked: false, rank: null, score: 2 });
      // The retake didn't change anyone's rank
      const midAttempt = (await mid.get("/api/v1/me/attempts")).body.data[0];
      expect(
        (await mid.get(`/api/v1/attempts/${midAttempt.id}/result`)).body.data.rank,
      ).toMatchObject({ rank: 2, total: 3, percentile: 50 });
    });

    it("finalises an attempt once time is up (lazily and via the job path)", async () => {
      const { testId, questionIds } = await publishedTest(2);
      const s = await student();
      const att = (await s.post(`/api/v1/tests/${testId}/attempts`).expect(200)).body.data;
      await s
        .put(`/api/v1/attempts/${att.id}/answers`)
        .send({ answers: { [questionIds[0]!]: "A" } })
        .expect(200);
      // Pretend the 30 minutes (plus grace) passed.
      await prisma.testAttempt.update({
        where: { id: att.id },
        data: {
          startedAt: new Date(Date.now() - 31 * 60_000),
          deadlineAt: new Date(Date.now() - 60_000),
        },
      });
      expect(
        (
          await s
            .put(`/api/v1/attempts/${att.id}/answers`)
            .send({ answers: { [questionIds[1]!]: "B" } })
            .expect(409)
        ).body.error.code,
      ).toBe("ATTEMPT_CLOSED");
      const viewed = (await s.get(`/api/v1/attempts/${att.id}`).expect(200)).body.data;
      expect(viewed.status).toBe("submitted");
      const result = (await s.get(`/api/v1/attempts/${att.id}/result`).expect(200)).body.data;
      expect(result).toMatchObject({
        score: 1,
        autoSubmitted: true,
        timeTakenSec: expect.any(Number),
      });
      expect(result.timeTakenSec).toBeLessThanOrEqual(30 * 60 + 1);

      // The job path is idempotent: finalising again changes nothing.
      await app.get(AttemptsService).finalize(att.id, true);
      expect((await s.get(`/api/v1/attempts/${att.id}/result`)).body.data.score).toBe(1);
    });

    it("two simultaneous starts create only one running attempt", async () => {
      const { testId } = await publishedTest(1);
      const s = await student();
      const [a, b] = await Promise.all([
        s.post(`/api/v1/tests/${testId}/attempts`),
        s.post(`/api/v1/tests/${testId}/attempts`),
      ]);
      expect(a.body.data.id).toBe(b.body.data.id);
      expect(await prisma.testAttempt.count({ where: { testId } })).toBe(1);
    });

    it("paid tests and notes stay locked until subscriptions exist (Phase 6)", async () => {
      const { testId } = await publishedTest(1, { isFree: false });
      const s = await student();
      expect((await s.post(`/api/v1/tests/${testId}/attempts`).expect(403)).body.error.code).toBe(
        "SUBSCRIPTION_REQUIRED",
      );
      expect(
        (await request(app.getHttpServer()).post(`/api/v1/tests/${testId}/attempts`).expect(401))
          .body.error.code,
      ).toBe("UNAUTHORIZED");
      const listed = (await s.get("/api/v1/tests?exam=rpsc-acp").expect(200)).body.data.find(
        (t: { id: string }) => t.id === testId,
      );
      expect(listed).toMatchObject({ locked: true, isFree: false });

      const note = (
        await cm.agent
          .post("/api/v1/admin/content/notes")
          .send({
            examId,
            subjectId,
            title: "Premium deadlock notes",
            language: "en",
            bodyHtml: "<p>secret</p>",
            isFree: false,
          })
          .expect(201)
      ).body.data;
      await root.agent
        .post(`/api/v1/admin/content/notes/${note.id}/workflow`)
        .send({ action: "publish" })
        .expect(200);
      expect(
        (await request(app.getHttpServer()).get(`/api/v1/content/notes/${note.id}`).expect(401))
          .body.error.code,
      ).toBe("LOGIN_REQUIRED");
      expect((await s.get(`/api/v1/content/notes/${note.id}`).expect(403)).body.error.code).toBe(
        "SUBSCRIPTION_REQUIRED",
      );
    });

    it("respects the test schedule", async () => {
      const { testId } = await publishedTest(1, {
        availableFrom: new Date(Date.now() + 86_400_000).toISOString(),
      });
      expect(
        (await (await student()).post(`/api/v1/tests/${testId}/attempts`).expect(409)).body.error
          .code,
      ).toBe("TEST_NOT_AVAILABLE");
    });
  });

  it("public exam page lists published content only", async () => {
    const exam = (
      await request(app.getHttpServer()).get("/api/v1/content/exams/rpsc-programmer").expect(200)
    ).body.data;
    expect(exam.subjects.map((s: { slug: string }) => s.slug)).toEqual([
      "data-structures",
      "dbms",
      "networks",
    ]); // demo seed
    expect(exam.counts).toMatchObject({ notes: 3, tests: 2 });
    const notes = (
      await request(app.getHttpServer())
        .get("/api/v1/content/exams/rpsc-programmer/notes?language=hi")
        .expect(200)
    ).body.data;
    expect(notes).toHaveLength(1);
    const free = (
      await request(app.getHttpServer()).get(`/api/v1/content/notes/${notes[0].id}`).expect(200)
    ).body.data;
    expect(free.bodyHtml).toContain("स्टैक");
  });
});

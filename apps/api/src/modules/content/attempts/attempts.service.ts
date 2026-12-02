import { InjectQueue } from "@nestjs/bullmq";
import { ConflictException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import {
  type AttemptDto,
  type AttemptQuestionDto,
  type AttemptResultDto,
  type OptionKey,
} from "@repo/types";
import { Queue } from "bullmq";
import { Prisma } from "../../../generated/prisma/client.js";
import { PrismaService } from "../../../prisma/prisma.service.js";
import { uniqueTarget } from "../../../prisma/prisma-errors.js";
import { QUEUES } from "../../../redis/queue.module.js";
import { SubscriptionService } from "../../subscriptions/subscription.service.js";
import { scoreAttempt } from "./scoring.js";

/**
 * Network grace after the deadline: a save/submit sent at 00:00 that arrives
 * a few seconds late still counts. Time taken is capped at the duration.
 */
export const DEADLINE_GRACE_MS = 30_000;
export const FINALIZE_JOB = "finalize";

type Answers = Record<string, OptionKey | null>;
const num = (d: Prisma.Decimal | null) => (d === null ? 0 : d.toNumber());

const notFound = () => new NotFoundException({ code: "NOT_FOUND", message: "Attempt not found" });

@Injectable()
export class AttemptsService {
  private readonly logger = new Logger(AttemptsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptions: SubscriptionService,
    @InjectQueue(QUEUES.ATTEMPTS) private readonly queue: Queue,
  ) {}

  /**
   * Starts a test, or resumes the running attempt (refresh, second tab).
   * Only the first attempt ever is ranked; later ones are practice.
   */
  async start(userId: string, testId: string): Promise<AttemptDto> {
    const test = await this.liveTest(testId);
    const now = new Date();
    if (
      (test.availableFrom && test.availableFrom > now) ||
      (test.availableUntil && test.availableUntil < now)
    ) {
      throw new ConflictException({
        code: "TEST_NOT_AVAILABLE",
        message: "This test isn't open right now",
      });
    }
    await this.subscriptions.assertAccess(userId, test);

    const running = await this.prisma.testAttempt.findFirst({
      where: { userId, testId, status: "in_progress" },
    });
    if (running) {
      if (this.isOverdue(running.deadlineAt)) await this.finalize(running.id, true);
      else return this.toDto(running.id);
    }

    const attemptNo = (await this.prisma.testAttempt.count({ where: { userId, testId } })) + 1;
    try {
      const attempt = await this.prisma.testAttempt.create({
        data: {
          userId,
          testId,
          attemptNo,
          isRanked: attemptNo === 1,
          startedAt: now,
          deadlineAt: new Date(now.getTime() + test.durationMin * 60_000),
        },
      });
      // Safety net: finalise even if the student closes the tab and never comes back.
      await this.queue.add(
        FINALIZE_JOB,
        { attemptId: attempt.id },
        { jobId: `finalize-${attempt.id}`, delay: test.durationMin * 60_000 + DEADLINE_GRACE_MS },
      );
      return this.toDto(attempt.id);
    } catch (err) {
      // Two starts at once: the partial unique index lets only one through.
      if (uniqueTarget(err)) {
        const winner = await this.prisma.testAttempt.findFirst({
          where: { userId, testId, status: "in_progress" },
        });
        if (winner) return this.toDto(winner.id);
      }
      throw err;
    }
  }

  async get(userId: string, attemptId: string): Promise<AttemptDto> {
    const attempt = await this.owned(userId, attemptId);
    if (attempt.status === "in_progress" && this.isOverdue(attempt.deadlineAt))
      await this.finalize(attemptId, true);
    return this.toDto(attemptId);
  }

  /** Autosave. Merges, so the client can send only what changed. */
  async saveAnswers(
    userId: string,
    attemptId: string,
    answers: Answers,
  ): Promise<{ saved: number }> {
    const attempt = await this.owned(userId, attemptId);
    this.assertOpen(attempt);
    const valid = await this.questionIds(attempt.testId);
    const clean = Object.fromEntries(Object.entries(answers).filter(([qid]) => valid.has(qid)));
    const merged = { ...(attempt.answers as Answers), ...clean };
    const { count } = await this.prisma.testAttempt.updateMany({
      where: { id: attemptId, status: "in_progress" },
      data: { answers: merged },
    });
    if (count !== 1) throw closed();
    return { saved: Object.keys(clean).length };
  }

  async submit(userId: string, attemptId: string, answers?: Answers): Promise<AttemptResultDto> {
    const attempt = await this.owned(userId, attemptId);
    if (attempt.status === "in_progress") {
      if (answers && !this.isOverdue(attempt.deadlineAt))
        await this.saveAnswers(userId, attemptId, answers);
      await this.finalize(attemptId, false);
    }
    return this.result(userId, attemptId);
  }

  /**
   * Scores and closes an attempt (idempotent: only an in_progress row is
   * updated, so a late submit and the timeout job can't both score it).
   * The answer key is snapshotted so later question edits don't change results.
   */
  async finalize(attemptId: string, auto: boolean): Promise<void> {
    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
      include: { test: true },
    });
    if (!attempt || attempt.status !== "in_progress") return;
    const rows = await this.prisma.testQuestion.findMany({
      where: { testId: attempt.testId },
      include: { question: { select: { correctOption: true } } },
    });
    const answerKey = Object.fromEntries(
      rows.map((r) => [r.questionId, r.question.correctOption as OptionKey]),
    );
    const scored = scoreAttempt({
      answerKey,
      answers: attempt.answers as Answers,
      marksPerQuestion: num(attempt.test.marksPerQuestion),
      negativeMarks: num(attempt.test.negativeMarks),
    });
    const now = new Date();
    const end = now < attempt.deadlineAt ? now : attempt.deadlineAt;
    const { count } = await this.prisma.testAttempt.updateMany({
      where: { id: attemptId, status: "in_progress" },
      data: {
        status: "submitted",
        submittedAt: now,
        answerKey,
        score: scored.score,
        maxScore: scored.maxScore,
        correct: scored.correct,
        wrong: scored.wrong,
        unanswered: scored.unanswered,
        timeTakenSec: Math.max(0, Math.round((end.getTime() - attempt.startedAt.getTime()) / 1000)),
        autoSubmitted: auto || now.getTime() > attempt.deadlineAt.getTime() + DEADLINE_GRACE_MS,
      },
    });
    if (count === 1) this.logger.log({ attemptId, score: scored.score, auto }, "Attempt finalised");
    await this.queue.remove(`finalize-${attemptId}`).catch(() => undefined);
  }

  async result(userId: string, attemptId: string): Promise<AttemptResultDto> {
    const attempt = await this.owned(userId, attemptId);
    if (attempt.status !== "submitted")
      throw new ConflictException({
        code: "ATTEMPT_IN_PROGRESS",
        message: "Submit the test to see results",
      });
    const test = await this.prisma.test.findUniqueOrThrow({
      where: { id: attempt.testId },
      select: { title: true },
    });
    const key = (attempt.answerKey ?? {}) as Record<string, OptionKey>;
    const answers = attempt.answers as Answers;
    const questions = (await this.questions(attempt.testId, true)).map((q) => ({
      ...q,
      correctOption: key[q.id] ?? q.correctOption,
      chosen: answers[q.id] ?? null,
      explanation: q.explanation,
      isCorrect: !!answers[q.id] && answers[q.id] === (key[q.id] ?? q.correctOption),
    }));
    return {
      attemptId: attempt.id,
      testId: attempt.testId,
      testTitle: test.title,
      attemptNo: attempt.attemptNo,
      isRanked: attempt.isRanked,
      autoSubmitted: attempt.autoSubmitted,
      score: num(attempt.score),
      maxScore: num(attempt.maxScore),
      correct: attempt.correct ?? 0,
      wrong: attempt.wrong ?? 0,
      unanswered: attempt.unanswered ?? 0,
      timeTakenSec: attempt.timeTakenSec ?? 0,
      submittedAt: attempt.submittedAt!.toISOString(),
      rank: attempt.isRanked ? await this.rank(attempt.testId, attempt.id) : null,
      questions: questions.map(({ correctOption, explanation, ...q }) => ({
        ...q,
        correctOption: correctOption as OptionKey,
        explanation,
      })),
    };
  }

  /**
   * Rank among first (ranked) attempts: higher score first, then faster.
   * RANK() gives ties the same rank (1, 2, 2, 4). Done in SQL with a window
   * function because Prisma's query API has no equivalent.
   */
  async rank(
    testId: string,
    attemptId: string,
  ): Promise<{ rank: number; total: number; percentile: number } | null> {
    const rows = await this.prisma.$queryRaw<{ rank: bigint; total: bigint }[]>`
      SELECT ranked.rank, ranked.total FROM (
        SELECT id,
               RANK() OVER (PARTITION BY test_id ORDER BY score DESC, time_taken_sec ASC) AS rank,
               COUNT(*) OVER (PARTITION BY test_id) AS total
        FROM test_attempts
        WHERE test_id = ${testId}::uuid AND is_ranked = true AND status = 'submitted'
      ) ranked
      WHERE ranked.id = ${attemptId}::uuid`;
    const row = rows[0];
    if (!row) return null;
    const rank = Number(row.rank);
    const total = Number(row.total);
    // Share of ranked students you scored better than (0–100).
    const percentile = total <= 1 ? 100 : Math.round(((total - rank) / (total - 1)) * 1000) / 10;
    return { rank, total, percentile };
  }

  async myAttempts(userId: string) {
    const rows = await this.prisma.testAttempt.findMany({
      where: { userId },
      include: {
        test: {
          select: { title: true, exam: { select: { slug: true, name: true, nameHi: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return rows.map((a) => ({
      id: a.id,
      testId: a.testId,
      testTitle: a.test.title,
      exam: a.test.exam,
      attemptNo: a.attemptNo,
      isRanked: a.isRanked,
      status: a.status,
      score: a.score === null ? null : num(a.score),
      maxScore: a.maxScore === null ? null : num(a.maxScore),
      startedAt: a.startedAt.toISOString(),
      deadlineAt: a.deadlineAt.toISOString(),
      submittedAt: a.submittedAt?.toISOString() ?? null,
    }));
  }

  // ---------------------------------------------------------------------

  private async toDto(attemptId: string): Promise<AttemptDto> {
    const a = await this.prisma.testAttempt.findUniqueOrThrow({
      where: { id: attemptId },
      include: { test: true },
    });
    return {
      id: a.id,
      testId: a.testId,
      testTitle: a.test.title,
      attemptNo: a.attemptNo,
      isRanked: a.isRanked,
      status: a.status,
      startedAt: a.startedAt.toISOString(),
      deadlineAt: a.deadlineAt.toISOString(),
      serverNow: new Date().toISOString(),
      // Never send the answer key while the test is running.
      questions: (await this.questions(a.testId, false)).map(
        ({ correctOption: _c, explanation: _e, ...q }) => q,
      ),
      answers: a.answers as Answers,
      marksPerQuestion: num(a.test.marksPerQuestion),
      negativeMarks: num(a.test.negativeMarks),
    };
  }

  private async questions(
    testId: string,
    withSolutions: boolean,
  ): Promise<(AttemptQuestionDto & { correctOption: string; explanation: string | null })[]> {
    const rows = await this.prisma.testQuestion.findMany({
      where: { testId },
      orderBy: { position: "asc" },
      include: {
        question: {
          select: {
            id: true,
            text: true,
            options: true,
            language: true,
            correctOption: true,
            explanation: true,
          },
        },
      },
    });
    return rows.map((r) => ({
      id: r.question.id,
      position: r.position,
      text: r.question.text,
      options: r.question.options as AttemptQuestionDto["options"],
      language: r.question.language,
      correctOption: withSolutions ? r.question.correctOption : "",
      explanation: withSolutions ? r.question.explanation : null,
    }));
  }

  private async questionIds(testId: string): Promise<Set<string>> {
    const rows = await this.prisma.testQuestion.findMany({
      where: { testId },
      select: { questionId: true },
    });
    return new Set(rows.map((r) => r.questionId));
  }

  private async liveTest(testId: string) {
    const test = await this.prisma.test.findFirst({
      where: { id: testId, status: "published", deletedAt: null },
    });
    if (!test) throw new NotFoundException({ code: "NOT_FOUND", message: "Test not found" });
    return test;
  }

  private async owned(userId: string, attemptId: string) {
    const attempt = await this.prisma.testAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw notFound();
    // Someone else's attempt looks exactly like a missing one.
    if (attempt.userId !== userId) throw notFound();
    return attempt;
  }

  private assertOpen(attempt: { status: string; deadlineAt: Date }) {
    if (attempt.status !== "in_progress" || this.isOverdue(attempt.deadlineAt)) throw closed();
  }

  private isOverdue(deadline: Date): boolean {
    return Date.now() > deadline.getTime() + DEADLINE_GRACE_MS;
  }
}

const closed = () =>
  new ConflictException({ code: "ATTEMPT_CLOSED", message: "Time is up for this attempt" });

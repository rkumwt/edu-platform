import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../../prisma/prisma.service.js";
import { SubscriptionService } from "../../subscriptions/subscription.service.js";

const live = { status: "published" as const, deletedAt: null };
const toNum = (d: { toNumber(): number }) => d.toNumber();

/** Test catalogue for students: info only, never the questions. */
@Injectable()
export class TestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptions: SubscriptionService,
  ) {}

  async list(userId: string | undefined, filter: { examSlug?: string; examIds?: string[] }) {
    const tests = await this.prisma.test.findMany({
      where: {
        ...live,
        exam: { isActive: true, ...(filter.examSlug ? { slug: filter.examSlug } : {}) },
        ...(filter.examIds ? { examId: { in: filter.examIds } } : {}),
      },
      include: {
        exam: { select: { slug: true, name: true, nameHi: true } },
        _count: { select: { questions: true } },
      },
      orderBy: [{ isFree: "desc" }, { publishedAt: "desc" }],
    });
    const attempts = userId
      ? await this.prisma.testAttempt.findMany({
          where: { userId, testId: { in: tests.map((t) => t.id) } },
          select: {
            id: true,
            testId: true,
            status: true,
            score: true,
            maxScore: true,
            attemptNo: true,
          },
          orderBy: { attemptNo: "desc" },
        })
      : [];
    return Promise.all(
      tests.map(async (t) => {
        const mine = attempts.filter((a) => a.testId === t.id);
        const running = mine.find((a) => a.status === "in_progress");
        const best = mine
          .filter((a) => a.score !== null)
          .sort((a, b) => toNum(b.score!) - toNum(a.score!))[0];
        return {
          id: t.id,
          title: t.title,
          description: t.description,
          exam: t.exam,
          durationMin: t.durationMin,
          questionCount: t._count.questions,
          marksPerQuestion: toNum(t.marksPerQuestion),
          negativeMarks: toNum(t.negativeMarks),
          isFree: t.isFree,
          availableFrom: t.availableFrom?.toISOString() ?? null,
          availableUntil: t.availableUntil?.toISOString() ?? null,
          locked: !(await this.subscriptions.canAccess(userId, t)),
          my: userId
            ? {
                attempts: mine.length,
                inProgressAttemptId: running?.id ?? null,
                lastSubmittedAttemptId: mine.find((a) => a.status === "submitted")?.id ?? null,
                bestScore: best ? toNum(best.score!) : null,
              }
            : null,
        };
      }),
    );
  }

  async get(userId: string | undefined, id: string) {
    const test = await this.prisma.test.findFirst({
      where: { id, ...live },
      select: { examId: true },
    });
    if (!test) throw new NotFoundException({ code: "NOT_FOUND", message: "Test not found" });
    const [row] = (await this.list(userId, { examIds: [test.examId] })).filter((t) => t.id === id);
    return row!;
  }

  /** Tests for the exams the student chose at onboarding. */
  async forUser(userId: string) {
    const targets = await this.prisma.userTargetExam.findMany({
      where: { userId },
      select: { examId: true },
    });
    return this.list(userId, { examIds: targets.map((t) => t.examId) });
  }
}

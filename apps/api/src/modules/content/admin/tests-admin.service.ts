import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { type ContentStatus, type WorkflowAction } from "@repo/types";
import { type AdminPrincipal } from "../../admin/access/admin-principal.js";
import { assertExamAccess } from "../../admin/access/exam-scope.js";
import { PrismaService } from "../../../prisma/prisma.service.js";
import {
  assertDeletable,
  assertVisible,
  contentWhere,
  editData,
  workflowData,
} from "./content-helpers.js";

interface TestInput {
  examId: string;
  title: string;
  description: string | null;
  durationMin: number;
  marksPerQuestion: number;
  negativeMarks: number;
  isFree: boolean;
  availableFrom: string | null;
  availableUntil: string | null;
}

const toDates = <T extends { availableFrom?: string | null; availableUntil?: string | null }>(
  t: T,
) => ({
  ...t,
  ...(t.availableFrom !== undefined
    ? { availableFrom: t.availableFrom ? new Date(t.availableFrom) : null }
    : {}),
  ...(t.availableUntil !== undefined
    ? { availableUntil: t.availableUntil ? new Date(t.availableUntil) : null }
    : {}),
});

@Injectable()
export class TestsAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    admin: AdminPrincipal,
    q: { examId?: string; status?: ContentStatus; q?: string; page: number; pageSize: number },
  ) {
    const where = {
      ...contentWhere(admin, q),
      ...(q.q ? { title: { contains: q.q, mode: "insensitive" as const } } : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.test.count({ where }),
      this.prisma.test.findMany({
        where,
        include: { _count: { select: { questions: true, attempts: true } } },
        orderBy: { updatedAt: "desc" },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    return { total, items: items.map(serialize) };
  }

  async get(admin: AdminPrincipal, id: string) {
    const test = assertVisible(
      await this.prisma.test.findUnique({
        where: { id },
        include: {
          questions: {
            orderBy: { position: "asc" },
            include: {
              question: {
                select: {
                  id: true,
                  text: true,
                  status: true,
                  difficulty: true,
                  language: true,
                  subject: { select: { name: true } },
                },
              },
            },
          },
          _count: { select: { attempts: true } },
        },
      }),
      admin,
      "Test",
    );
    return {
      ...serialize(test),
      questions: test.questions.map((tq) => ({ position: tq.position, ...tq.question })),
    };
  }

  async create(admin: AdminPrincipal, input: TestInput) {
    assertExamAccess(admin, input.examId);
    return serialize(
      await this.prisma.test.create({
        data: { ...toDates(input), createdById: admin.userId, updatedById: admin.userId },
      }),
    );
  }

  async update(admin: AdminPrincipal, id: string, input: Partial<Omit<TestInput, "examId">>) {
    const before = await this.get(admin, id);
    const after = await this.prisma.test.update({
      where: { id },
      data: { ...toDates(input), ...editData(before.status, admin.userId) },
    });
    return { before, after: serialize(after) };
  }

  /** Replaces the ordered question list. Questions must be from the same exam. */
  async setQuestions(admin: AdminPrincipal, id: string, questionIds: string[]) {
    const test = await this.get(admin, id);
    const data = editData(test.status, admin.userId);
    const unique = [...new Set(questionIds)];
    if (unique.length !== questionIds.length)
      throw new BadRequestException({
        code: "DUPLICATE_QUESTION",
        message: "A question appears twice",
      });
    const found = await this.prisma.question.count({
      where: { id: { in: unique }, examId: test.examId, deletedAt: null },
    });
    if (found !== unique.length)
      throw new BadRequestException({
        code: "INVALID_QUESTION",
        message: "Some questions don't exist or belong to another exam",
      });
    await this.prisma.$transaction([
      this.prisma.testQuestion.deleteMany({ where: { testId: id } }),
      this.prisma.testQuestion.createMany({
        data: unique.map((questionId, i) => ({ testId: id, questionId, position: i + 1 })),
      }),
      this.prisma.test.update({ where: { id }, data }),
    ]);
    return {
      before: { questionIds: test.questions.map((q) => q.id) },
      after: { questionIds: unique },
    };
  }

  /** A test can only go live (or to review) with at least one question, all published. */
  async workflow(admin: AdminPrincipal, id: string, action: WorkflowAction, note?: string) {
    const before = await this.get(admin, id);
    if (action === "submit" || action === "publish") {
      if (before.questions.length === 0)
        throw new ConflictException({ code: "TEST_EMPTY", message: "Add questions first" });
      const unpublished = before.questions.filter((q) => q.status !== "published").length;
      if (unpublished) {
        throw new ConflictException({
          code: "QUESTIONS_NOT_PUBLISHED",
          message: `${unpublished} question(s) in this test aren't published yet`,
        });
      }
    }
    const after = await this.prisma.test.update({
      where: { id },
      data: workflowData(before.status, action, admin, note),
    });
    return {
      before: { status: before.status },
      after: { status: after.status, reviewNote: after.reviewNote },
    };
  }

  async remove(admin: AdminPrincipal, id: string) {
    const test = await this.get(admin, id);
    assertDeletable(test.status);
    await this.prisma.test.update({
      where: { id },
      data: { deletedAt: new Date(), updatedById: admin.userId },
    });
    return { id, title: test.title };
  }
}

function serialize<
  T extends {
    marksPerQuestion: { toNumber(): number } | number;
    negativeMarks: { toNumber(): number } | number;
  },
>(t: T) {
  const num = (v: { toNumber(): number } | number) => (typeof v === "number" ? v : v.toNumber());
  return { ...t, marksPerQuestion: num(t.marksPerQuestion), negativeMarks: num(t.negativeMarks) };
}

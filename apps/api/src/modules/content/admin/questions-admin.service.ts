import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { type ContentStatus, type Difficulty, type WorkflowAction } from "@repo/types";
import { type AdminPrincipal } from "../../admin/access/admin-principal.js";
import { assertExamAccess } from "../../admin/access/exam-scope.js";
import { type Prisma } from "../../../generated/prisma/client.js";
import { PrismaService } from "../../../prisma/prisma.service.js";
import {
  assertDeletable,
  assertTaxonomy,
  assertVisible,
  contentWhere,
  editData,
  workflowData,
} from "./content-helpers.js";
import {
  IMPORT_MAX_ROWS,
  type ImportedQuestion,
  readRows,
  type RowError,
  validateRows,
} from "./question-import.js";

type QuestionInput = ImportedQuestion;

@Injectable()
export class QuestionsAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    admin: AdminPrincipal,
    q: {
      examId?: string;
      subjectId?: string;
      topicId?: string;
      status?: ContentStatus;
      language?: "en" | "hi";
      difficulty?: Difficulty;
      q?: string;
      page: number;
      pageSize: number;
    },
  ) {
    const where: Prisma.QuestionWhereInput = {
      ...contentWhere(admin, q),
      ...(q.difficulty ? { difficulty: q.difficulty } : {}),
      ...(q.q ? { text: { contains: q.q, mode: "insensitive" } } : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.question.count({ where }),
      this.prisma.question.findMany({
        where,
        include: {
          subject: { select: { name: true } },
          topic: { select: { name: true } },
          _count: { select: { tests: true } },
        },
        orderBy: { updatedAt: "desc" },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    return { total, items };
  }

  async get(admin: AdminPrincipal, id: string) {
    return assertVisible(
      await this.prisma.question.findUnique({ where: { id } }),
      admin,
      "Question",
    );
  }

  async create(admin: AdminPrincipal, input: QuestionInput) {
    assertExamAccess(admin, input.examId);
    await assertTaxonomy(this.prisma, input.examId, input.subjectId, input.topicId);
    return this.prisma.question.create({
      data: { ...input, createdById: admin.userId, updatedById: admin.userId },
    });
  }

  async update(admin: AdminPrincipal, id: string, input: Partial<Omit<QuestionInput, "examId">>) {
    const before = await this.get(admin, id);
    await assertTaxonomy(
      this.prisma,
      before.examId,
      input.subjectId ?? before.subjectId,
      input.topicId !== undefined ? input.topicId : before.topicId,
    );
    const after = await this.prisma.question.update({
      where: { id },
      data: { ...input, ...editData(before.status, admin.userId) },
    });
    return { before, after };
  }

  async workflow(admin: AdminPrincipal, id: string, action: WorkflowAction, note?: string) {
    const before = await this.get(admin, id);
    // A question can't disappear from under a live test.
    if (action === "unpublish") {
      const live = await this.prisma.testQuestion.count({
        where: { questionId: id, test: { status: "published", deletedAt: null } },
      });
      if (live)
        throw new ConflictException({
          code: "QUESTION_IN_PUBLISHED_TEST",
          message: "Unpublish the tests that use this question first",
        });
    }
    const after = await this.prisma.question.update({
      where: { id },
      data: workflowData(before.status, action, admin, note),
    });
    return {
      before: { status: before.status },
      after: { status: after.status, reviewNote: after.reviewNote },
    };
  }

  async remove(admin: AdminPrincipal, id: string) {
    const q = await this.get(admin, id);
    assertDeletable(q.status);
    if (await this.prisma.testQuestion.count({ where: { questionId: id } })) {
      throw new ConflictException({
        code: "IN_USE",
        message: "Remove this question from its tests first",
      });
    }
    await this.prisma.question.update({
      where: { id },
      data: { deletedAt: new Date(), updatedById: admin.userId },
    });
    return q;
  }

  /**
   * Bulk import from CSV/XLSX. Always validates the whole file first; with
   * dryRun=false and no errors, inserts everything in one transaction (all
   * or nothing) as drafts.
   */
  async import(
    admin: AdminPrincipal,
    examId: string,
    file: { buffer: Buffer; originalname: string } | undefined,
    dryRun: boolean,
  ) {
    assertExamAccess(admin, examId);
    if (!file)
      throw new BadRequestException({
        code: "FILE_REQUIRED",
        message: "Choose a .csv or .xlsx file",
      });
    let rows;
    try {
      rows = await readRows(file.buffer, file.originalname);
    } catch {
      throw new BadRequestException({
        code: "UNSUPPORTED_FILE",
        message: "Use a .csv or .xlsx file",
      });
    }
    if (rows.length === 0)
      throw new BadRequestException({ code: "EMPTY_FILE", message: "No rows found" });
    if (rows.length > IMPORT_MAX_ROWS)
      throw new BadRequestException({
        code: "TOO_MANY_ROWS",
        message: `Up to ${IMPORT_MAX_ROWS} rows per file`,
      });

    const subjects = await this.prisma.subject.findMany({
      where: { examId },
      include: { topics: true },
    });
    const { questions, errors } = validateRows(rows, { examId, subjects });
    const summary: {
      total: number;
      valid: number;
      errors: RowError[];
      imported: number;
      preview: QuestionInput[];
    } = {
      total: rows.length,
      valid: questions.length,
      errors,
      imported: 0,
      preview: questions.slice(0, 10),
    };
    if (dryRun || errors.length) return summary;

    await this.prisma.$transaction(
      questions.map((q) =>
        this.prisma.question.create({
          data: { ...q, createdById: admin.userId, updatedById: admin.userId },
        }),
      ),
    );
    return { ...summary, imported: questions.length };
  }
}

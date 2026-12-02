import { Injectable } from "@nestjs/common";
import { type ContentStatus, type WorkflowAction } from "@repo/types";
import { type AdminPrincipal } from "../../admin/access/admin-principal.js";
import { assertExamAccess } from "../../admin/access/exam-scope.js";
import { PrismaService } from "../../../prisma/prisma.service.js";
import { sanitizeNoteHtml } from "../shared/sanitize.js";
import {
  assertDeletable,
  assertTaxonomy,
  assertVisible,
  contentWhere,
  editData,
  workflowData,
} from "./content-helpers.js";

interface NoteInput {
  examId: string;
  subjectId: string;
  topicId: string | null;
  title: string;
  language: "en" | "hi";
  bodyHtml: string;
  isFree: boolean;
}

@Injectable()
export class NotesAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    admin: AdminPrincipal,
    q: {
      examId?: string;
      subjectId?: string;
      topicId?: string;
      status?: ContentStatus;
      language?: "en" | "hi";
      q?: string;
      page: number;
      pageSize: number;
    },
  ) {
    const where = {
      ...contentWhere(admin, q),
      ...(q.q ? { title: { contains: q.q, mode: "insensitive" as const } } : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.note.count({ where }),
      this.prisma.note.findMany({
        where,
        select: {
          id: true,
          title: true,
          language: true,
          status: true,
          isFree: true,
          examId: true,
          updatedAt: true,
          subject: { select: { name: true } },
          topic: { select: { name: true } },
        },
        orderBy: { updatedAt: "desc" },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    return { total, items };
  }

  async get(admin: AdminPrincipal, id: string) {
    return assertVisible(await this.prisma.note.findUnique({ where: { id } }), admin, "Note");
  }

  async create(admin: AdminPrincipal, input: NoteInput) {
    assertExamAccess(admin, input.examId);
    await assertTaxonomy(this.prisma, input.examId, input.subjectId, input.topicId);
    return this.prisma.note.create({
      data: {
        ...input,
        bodyHtml: sanitizeNoteHtml(input.bodyHtml),
        createdById: admin.userId,
        updatedById: admin.userId,
      },
    });
  }

  async update(admin: AdminPrincipal, id: string, input: Partial<Omit<NoteInput, "examId">>) {
    const before = await this.get(admin, id);
    await assertTaxonomy(
      this.prisma,
      before.examId,
      input.subjectId ?? before.subjectId,
      input.topicId !== undefined ? input.topicId : before.topicId,
    );
    const after = await this.prisma.note.update({
      where: { id },
      data: {
        ...input,
        ...(input.bodyHtml !== undefined ? { bodyHtml: sanitizeNoteHtml(input.bodyHtml) } : {}),
        ...editData(before.status, admin.userId),
      },
    });
    return { before, after };
  }

  async workflow(admin: AdminPrincipal, id: string, action: WorkflowAction, note?: string) {
    const before = await this.get(admin, id);
    const after = await this.prisma.note.update({
      where: { id },
      data: workflowData(before.status, action, admin, note),
    });
    return {
      before: { status: before.status },
      after: { status: after.status, reviewNote: after.reviewNote },
    };
  }

  async remove(admin: AdminPrincipal, id: string) {
    const note = await this.get(admin, id);
    assertDeletable(note.status);
    await this.prisma.note.update({
      where: { id },
      data: { deletedAt: new Date(), updatedById: admin.userId },
    });
    return note;
  }
}

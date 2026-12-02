import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { type ContentStatus, type WorkflowAction } from "@repo/types";
import { type AdminPrincipal } from "../../admin/access/admin-principal.js";
import { assertExamAccess, examScopeWhere } from "../../admin/access/exam-scope.js";
import { type PrismaService } from "../../../prisma/prisma.service.js";
import { nextStatus, statusAfterEdit, transitionData } from "../shared/workflow.js";

export const notFound = (what: string) =>
  new NotFoundException({ code: "NOT_FOUND", message: `${what} not found` });

/** Checks the subject (and optional topic) exist and belong to the exam. */
export async function assertTaxonomy(
  prisma: PrismaService,
  examId: string,
  subjectId: string | null | undefined,
  topicId: string | null | undefined,
) {
  if (subjectId) {
    const subject = await prisma.subject.findUnique({
      where: { id: subjectId },
      select: { examId: true },
    });
    if (!subject || subject.examId !== examId)
      throw new BadRequestException({
        code: "INVALID_SUBJECT",
        message: "Subject doesn't belong to this exam",
      });
  }
  if (topicId) {
    if (!subjectId)
      throw new BadRequestException({ code: "INVALID_TOPIC", message: "A topic needs a subject" });
    const topic = await prisma.topic.findUnique({
      where: { id: topicId },
      select: { subjectId: true },
    });
    if (!topic || topic.subjectId !== subjectId)
      throw new BadRequestException({
        code: "INVALID_TOPIC",
        message: "Topic doesn't belong to this subject",
      });
  }
}

/** Common list filters + exam scope for workflow content. */
export function contentWhere(
  admin: AdminPrincipal,
  q: {
    examId?: string;
    subjectId?: string;
    topicId?: string;
    status?: ContentStatus;
    language?: "en" | "hi";
  },
) {
  if (q.examId) assertExamAccess(admin, q.examId);
  return {
    deletedAt: null,
    ...examScopeWhere(admin),
    ...(q.examId ? { examId: q.examId } : {}),
    ...(q.subjectId ? { subjectId: q.subjectId } : {}),
    ...(q.topicId ? { topicId: q.topicId } : {}),
    ...(q.status ? { status: q.status } : {}),
    ...(q.language ? { language: q.language } : {}),
  };
}

/** Load an item for an admin: must exist, not deleted, and be inside their exam scope. */
export function assertVisible<T extends { examId: string; deletedAt: Date | null } | null>(
  item: T,
  admin: AdminPrincipal,
  what: string,
): NonNullable<T> {
  if (!item || item.deletedAt) throw notFound(what);
  assertExamAccess(admin, item.examId);
  return item as NonNullable<T>;
}

/** Fields to set when editing: who + the status edit rule (in_review → draft). */
export function editData(current: ContentStatus, adminId: string) {
  const status = statusAfterEdit(current);
  return {
    status,
    updatedById: adminId,
    ...(current === "in_review" ? { submittedAt: null } : {}),
  };
}

export function workflowData(
  current: ContentStatus,
  action: WorkflowAction,
  admin: AdminPrincipal,
  note?: string,
) {
  if (action === "reject" && !note?.trim()) {
    throw new BadRequestException({
      code: "NOTE_REQUIRED",
      message: "Tell the author what to fix",
    });
  }
  const to = nextStatus(current, action, admin.permissions);
  return { ...transitionData(action, to, admin.userId, note), updatedById: admin.userId };
}

export function assertDeletable(status: ContentStatus) {
  if (status === "published")
    throw new ConflictException({ code: "UNPUBLISH_FIRST", message: "Unpublish before deleting" });
}

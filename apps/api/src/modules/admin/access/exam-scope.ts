import { ForbiddenException } from "@nestjs/common";
import { type AdminPrincipal } from "./admin-principal.js";

/**
 * Exam scopes: an admin with scopes may only touch content of those exams;
 * no scopes = all exams. Content services (Phase 5) call these.
 */
export function canAccessExam(admin: Pick<AdminPrincipal, "examIds">, examId: string): boolean {
  return admin.examIds === null || admin.examIds.includes(examId);
}

export function assertExamAccess(admin: Pick<AdminPrincipal, "examIds">, examId: string): void {
  if (!canAccessExam(admin, examId)) {
    throw new ForbiddenException({
      code: "EXAM_OUT_OF_SCOPE",
      message: "You don't have access to this exam",
    });
  }
}

/** Prisma `where` fragment for exam-bound tables, e.g. `where: { ...examScopeWhere(admin) }`. */
export function examScopeWhere(
  admin: Pick<AdminPrincipal, "examIds">,
  field = "examId",
): Record<string, unknown> {
  return admin.examIds === null ? {} : { [field]: { in: [...admin.examIds] } };
}

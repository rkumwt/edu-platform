import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { type ContentStatus, PDF_MAX_BYTES, type WorkflowAction } from "@repo/types";
import { type AdminPrincipal } from "../../admin/access/admin-principal.js";
import { assertExamAccess } from "../../admin/access/exam-scope.js";
import { randomToken } from "../../auth/crypto.js";
import { PrismaService } from "../../../prisma/prisma.service.js";
import { STORAGE_ADAPTER, type StorageAdapter } from "../../../storage/storage.types.js";
import {
  assertDeletable,
  assertTaxonomy,
  assertVisible,
  contentWhere,
  editData,
  workflowData,
} from "./content-helpers.js";

interface FileMeta {
  examId: string;
  subjectId: string | null;
  topicId: string | null;
  title: string;
  language: "en" | "hi";
  isFree: boolean;
}

/** Real PDFs start with "%PDF-"; the browser-sent MIME type alone can be faked. */
export function isPdf(buffer: Buffer): boolean {
  return buffer.subarray(0, 5).toString("latin1") === "%PDF-";
}

@Injectable()
export class FilesAdminService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_ADAPTER) private readonly storage: StorageAdapter,
  ) {}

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
      this.prisma.contentFile.count({ where }),
      this.prisma.contentFile.findMany({
        where,
        include: { subject: { select: { name: true } }, topic: { select: { name: true } } },
        orderBy: { updatedAt: "desc" },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    return { total, items };
  }

  async get(admin: AdminPrincipal, id: string) {
    return assertVisible(
      await this.prisma.contentFile.findUnique({ where: { id } }),
      admin,
      "File",
    );
  }

  async upload(
    admin: AdminPrincipal,
    meta: FileMeta,
    file: { buffer: Buffer; size: number } | undefined,
  ) {
    assertExamAccess(admin, meta.examId);
    if (!file)
      throw new BadRequestException({ code: "FILE_REQUIRED", message: "Choose a PDF to upload" });
    if (file.size > PDF_MAX_BYTES)
      throw new BadRequestException({
        code: "PAYLOAD_TOO_LARGE",
        message: "PDFs can be up to 25 MB",
      });
    if (!isPdf(file.buffer))
      throw new BadRequestException({ code: "NOT_A_PDF", message: "That file isn't a PDF" });
    await assertTaxonomy(this.prisma, meta.examId, meta.subjectId, meta.topicId);
    // Private key (not under public/): students only ever get short-lived signed URLs.
    const storageKey = `content/files/${meta.examId}/${randomToken(12)}.pdf`;
    await this.storage.put(storageKey, file.buffer, { contentType: "application/pdf" });
    return this.prisma.contentFile.create({
      data: {
        ...meta,
        storageKey,
        sizeBytes: file.size,
        createdById: admin.userId,
        updatedById: admin.userId,
      },
    });
  }

  async update(admin: AdminPrincipal, id: string, input: Partial<Omit<FileMeta, "examId">>) {
    const before = await this.get(admin, id);
    const subjectId = input.subjectId !== undefined ? input.subjectId : before.subjectId;
    await assertTaxonomy(
      this.prisma,
      before.examId,
      subjectId,
      input.topicId !== undefined ? input.topicId : before.topicId,
    );
    const after = await this.prisma.contentFile.update({
      where: { id },
      data: { ...input, ...editData(before.status, admin.userId) },
    });
    return { before, after };
  }

  async previewUrl(admin: AdminPrincipal, id: string) {
    const file = await this.get(admin, id);
    return { url: await this.storage.getSignedUrl(file.storageKey, { expiresInSec: 600 }) };
  }

  async workflow(admin: AdminPrincipal, id: string, action: WorkflowAction, note?: string) {
    const before = await this.get(admin, id);
    const after = await this.prisma.contentFile.update({
      where: { id },
      data: workflowData(before.status, action, admin, note),
    });
    return {
      before: { status: before.status },
      after: { status: after.status, reviewNote: after.reviewNote },
    };
  }

  /** Soft delete keeps the row; the stored PDF is removed. */
  async remove(admin: AdminPrincipal, id: string) {
    const file = await this.get(admin, id);
    assertDeletable(file.status);
    await this.prisma.contentFile.update({
      where: { id },
      data: { deletedAt: new Date(), updatedById: admin.userId },
    });
    await this.storage.delete(file.storageKey).catch(() => undefined);
    return file;
  }
}

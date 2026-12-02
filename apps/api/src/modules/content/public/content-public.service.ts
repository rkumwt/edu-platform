import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { examFaqSchema, examPatternRowSchema, parseRows } from "@repo/types";
import { PrismaService } from "../../../prisma/prisma.service.js";
import { STORAGE_ADAPTER, type StorageAdapter } from "../../../storage/storage.types.js";
import { SubscriptionService } from "../../subscriptions/subscription.service.js";

const live = { status: "published" as const, deletedAt: null };
const notFound = () => new NotFoundException({ code: "NOT_FOUND", message: "Not found" });

/** What students (and anonymous visitors) can see: published content only. */
@Injectable()
export class ContentPublicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptions: SubscriptionService,
    @Inject(STORAGE_ADAPTER) private readonly storage: StorageAdapter,
  ) {}

  async exam(slug: string) {
    const exam = await this.prisma.exam.findFirst({
      where: { slug, isActive: true },
      select: {
        id: true,
        slug: true,
        name: true,
        nameHi: true,
        summary: true,
        summaryHi: true,
        pattern: true,
        faqs: true,
        subjects: {
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: {
            id: true,
            slug: true,
            name: true,
            nameHi: true,
            topics: {
              orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
              select: { id: true, slug: true, name: true, nameHi: true },
            },
          },
        },
      },
    });
    if (!exam) throw notFound();
    const [notes, files, tests] = await Promise.all([
      this.prisma.note.count({ where: { examId: exam.id, ...live } }),
      this.prisma.contentFile.count({ where: { examId: exam.id, ...live } }),
      this.prisma.test.count({ where: { examId: exam.id, ...live } }),
    ]);
    return {
      ...exam,
      pattern: parseRows(examPatternRowSchema, exam.pattern),
      faqs: parseRows(examFaqSchema, exam.faqs),
      counts: { notes, files, tests },
    };
  }

  async notes(
    slug: string,
    userId: string | undefined,
    filter: { subjectId?: string; language?: "en" | "hi" },
  ) {
    const exam = await this.examId(slug);
    const notes = await this.prisma.note.findMany({
      where: {
        examId: exam.id,
        ...live,
        ...(filter.subjectId ? { subjectId: filter.subjectId } : {}),
        ...(filter.language ? { language: filter.language } : {}),
      },
      select: {
        id: true,
        title: true,
        language: true,
        isFree: true,
        publishedAt: true,
        subject: { select: { id: true, name: true, nameHi: true } },
        topic: { select: { id: true, name: true, nameHi: true } },
      },
      orderBy: [{ subject: { sortOrder: "asc" } }, { publishedAt: "desc" }],
    });
    return Promise.all(
      notes.map(async (n) => ({
        ...n,
        locked: !(await this.subscriptions.canAccess(userId, {
          examId: exam.id,
          isFree: n.isFree,
        })),
      })),
    );
  }

  /** Free notes are public (and indexable); paid ones need a subscription. */
  async note(id: string, userId: string | undefined) {
    const note = await this.prisma.note.findFirst({
      where: { id, ...live },
      select: {
        id: true,
        title: true,
        language: true,
        isFree: true,
        bodyHtml: true,
        examId: true,
        publishedAt: true,
        updatedAt: true,
        exam: { select: { slug: true, name: true, nameHi: true } },
        subject: { select: { name: true, nameHi: true } },
        topic: { select: { name: true, nameHi: true } },
      },
    });
    if (!note) throw notFound();
    await this.subscriptions.assertAccess(userId, note);
    return note;
  }

  async files(slug: string, userId: string | undefined) {
    const exam = await this.examId(slug);
    const files = await this.prisma.contentFile.findMany({
      where: { examId: exam.id, ...live },
      select: {
        id: true,
        title: true,
        language: true,
        isFree: true,
        sizeBytes: true,
        subject: { select: { name: true, nameHi: true } },
      },
      orderBy: { publishedAt: "desc" },
    });
    return Promise.all(
      files.map(async (f) => ({
        ...f,
        locked: !(await this.subscriptions.canAccess(userId, {
          examId: exam.id,
          isFree: f.isFree,
        })),
      })),
    );
  }

  /** Short-lived signed URL (10 min) to the private PDF. */
  async fileUrl(id: string, userId: string | undefined) {
    const file = await this.prisma.contentFile.findFirst({
      where: { id, ...live },
      select: { examId: true, isFree: true, storageKey: true, title: true },
    });
    if (!file) throw notFound();
    await this.subscriptions.assertAccess(userId, file);
    return {
      title: file.title,
      url: await this.storage.getSignedUrl(file.storageKey, { expiresInSec: 600 }),
    };
  }

  private async examId(slug: string) {
    const exam = await this.prisma.exam.findFirst({
      where: { slug, isActive: true },
      select: { id: true },
    });
    if (!exam) throw notFound();
    return exam;
  }
}

import { Body, Get, NotFoundException, Param, ParseUUIDPipe, Put, Req } from "@nestjs/common";
import {
  examFaqSchema,
  examPatternRowSchema,
  parseRows,
  updateExamContentSchema,
} from "@repo/types";
import { type Request } from "express";
import { createZodDto } from "../../common/pipes/zod-validation.pipe.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { AdminController, Audit, RequirePermissions } from "./access/decorators.js";
import { setAudit } from "./audit/audit.service.js";

class ExamContentDto extends createZodDto(updateExamContentSchema) {}

const contentSelect = {
  id: true,
  slug: true,
  name: true,
  nameHi: true,
  summary: true,
  summaryHi: true,
  pattern: true,
  faqs: true,
} as const;

/** All exams (incl. inactive) for admin pickers, plus their public-page content. */
@AdminController("exams")
export class AdminExamsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list() {
    return this.prisma.exam.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, slug: true, name: true, nameHi: true, isActive: true },
    });
  }

  @Get(":id/content")
  @RequirePermissions("content.manage")
  async content(@Param("id", ParseUUIDPipe) id: string) {
    return this.view(await this.find(id));
  }

  /** Replaces the summary, pattern rows and FAQs shown on /exams/[slug]. */
  @Put(":id/content")
  @RequirePermissions("content.manage")
  @Audit("exam.content_update", "exam")
  async update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ExamContentDto,
    @Req() req: Request,
  ) {
    const before = this.view(await this.find(id));
    const exam = await this.prisma.exam.update({
      where: { id },
      data: {
        summary: dto.summary || null,
        summaryHi: dto.summaryHi || null,
        pattern: dto.pattern,
        faqs: dto.faqs,
      },
      select: contentSelect,
    });
    const after = this.view(exam);
    setAudit(req, { entityId: id, before, after });
    return after;
  }

  private async find(id: string) {
    const exam = await this.prisma.exam.findUnique({ where: { id }, select: contentSelect });
    if (!exam) throw new NotFoundException({ code: "NOT_FOUND", message: "Exam not found" });
    return exam;
  }

  private view(e: { pattern: unknown; faqs: unknown } & Record<string, unknown>) {
    return {
      ...e,
      pattern: parseRows(examPatternRowSchema, e.pattern),
      faqs: parseRows(examFaqSchema, e.faqs),
    };
  }
}

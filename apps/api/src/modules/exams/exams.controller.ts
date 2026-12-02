import { Controller, Get } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { type ExamSummary } from "@repo/types";
import { Public } from "../auth/decorators/public.decorator.js";
import { PrismaService } from "../../prisma/prisma.service.js";

@ApiTags("exams")
@Controller("exams")
export class ExamsController {
  constructor(private readonly prisma: PrismaService) {}

  /** Active exams, for onboarding and the public site. */
  @Public()
  @Get()
  list(): Promise<ExamSummary[]> {
    return this.prisma.exam.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, slug: true, name: true, nameHi: true, summary: true, summaryHi: true },
    });
  }
}

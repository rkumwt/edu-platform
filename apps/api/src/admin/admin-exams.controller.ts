import { Get } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { AdminController } from "./access/decorators.js";

/** All exams (incl. inactive) for admin pickers, e.g. exam scopes. */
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
}

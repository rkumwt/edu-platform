import { Get, Query } from "@nestjs/common";
import { auditLogQuerySchema } from "@repo/types";
import { Paginated } from "../../../common/pagination/pagination.js";
import { createZodDto } from "../../../common/pipes/zod-validation.pipe.js";
import { type Prisma } from "../../../generated/prisma/client.js";
import { PrismaService } from "../../../prisma/prisma.service.js";
import { AdminController, RequirePermissions } from "../access/decorators.js";

class AuditQueryDto extends createZodDto(auditLogQuerySchema) {}

@AdminController("audit-logs")
@RequirePermissions("audit.read")
export class AuditLogsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@Query() q: AuditQueryDto) {
    const where: Prisma.AuditLogWhereInput = {
      ...(q.adminUserId ? { adminUserId: q.adminUserId } : {}),
      ...(q.action ? { action: { startsWith: q.action } } : {}),
      ...(q.entityType ? { entityType: q.entityType } : {}),
      ...(q.entityId ? { entityId: q.entityId } : {}),
      ...(q.from || q.to
        ? {
            createdAt: {
              ...(q.from ? { gte: new Date(q.from) } : {}),
              ...(q.to ? { lte: new Date(q.to) } : {}),
            },
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        include: { admin: { select: { email: true, profile: { select: { fullName: true } } } } },
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    const items = rows.map((r) => ({
      id: r.id,
      admin: r.admin
        ? { id: r.adminUserId, email: r.admin.email, fullName: r.admin.profile?.fullName ?? null }
        : null,
      action: r.action,
      entityType: r.entityType,
      entityId: r.entityId,
      before: r.before,
      after: r.after,
      ip: r.ip,
      userAgent: r.userAgent,
      requestId: r.requestId,
      createdAt: r.createdAt.toISOString(),
    }));
    return new Paginated(items, total, q);
  }
}

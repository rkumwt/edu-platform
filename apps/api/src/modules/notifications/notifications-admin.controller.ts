import { Body, Get, HttpCode, Post, Query, Req } from "@nestjs/common";
import { paginationQuerySchema, sendNotificationSchema } from "@repo/types";
import { type Request } from "express";
import { z } from "zod";
import { type AdminPrincipal } from "../admin/access/admin-principal.js";
import {
  AdminController,
  Audit,
  CurrentAdmin,
  RequirePermissions,
} from "../admin/access/decorators.js";
import { setAudit } from "../admin/audit/audit.service.js";
import { Paginated } from "../../common/pagination/pagination.js";
import { createZodDto } from "../../common/pipes/zod-validation.pipe.js";
import { BroadcastsService } from "./broadcasts.service.js";
import { RemindersScheduler } from "./notifications.processor.js";
import { PushService } from "./push.service.js";

class SendDto extends createZodDto(sendNotificationSchema) {}
class PageDto extends createZodDto(paginationQuerySchema) {}
class ReachDto extends createZodDto(
  z.object({ audience: z.enum(["all", "exam"]), examId: z.uuid().optional() }),
) {}

@AdminController("notifications")
export class NotificationsAdminController {
  constructor(
    private readonly broadcasts: BroadcastsService,
    private readonly push: PushService,
    private readonly reminders: RemindersScheduler,
  ) {}

  @Get()
  @RequirePermissions("notifications.send")
  async list(@Query() q: PageDto) {
    const { items, total } = await this.broadcasts.list(q);
    return new Paginated(items, total, q);
  }

  /** Is push configured, and how many people would a message reach? */
  @Get("reach")
  @RequirePermissions("notifications.send")
  async reach(@Query() q: ReachDto, @CurrentAdmin() admin: AdminPrincipal) {
    return { enabled: this.push.enabled, ...(await this.broadcasts.reach(admin, q)) };
  }

  @Post()
  @HttpCode(202)
  @RequirePermissions("notifications.send")
  @Audit("notification.send", "notification")
  async send(@Body() dto: SendDto, @CurrentAdmin() admin: AdminPrincipal, @Req() req: Request) {
    const b = await this.broadcasts.create(admin, dto);
    setAudit(req, {
      entityId: b.id,
      after: { title: b.title, audience: b.audience, exam: b.exam?.name ?? null, url: b.url },
    });
    return b;
  }

  /** Run the hourly reminder scan now (useful after scheduling a test). */
  @Post("reminders/run")
  @HttpCode(202)
  @RequirePermissions("notifications.send")
  @Audit("notification.reminders_run", "notification")
  async runReminders() {
    await this.reminders.runNow();
    return { queued: true };
  }
}

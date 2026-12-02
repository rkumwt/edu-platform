import {
  Body,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
} from "@nestjs/common";
import {
  createRefundSchema,
  extendSubscriptionSchema,
  grantSubscriptionSchema,
  ordersQuerySchema,
  planInputSchema,
  planUpdateSchema,
} from "@repo/types";
import { type Request, type Response } from "express";
import { z } from "zod";
import { type AdminPrincipal } from "../../admin/access/admin-principal.js";
import {
  AdminController,
  Audit,
  CurrentAdmin,
  RequirePermissions,
} from "../../admin/access/decorators.js";
import { setAudit } from "../../admin/audit/audit.service.js";
import { Paginated } from "../../../common/pagination/pagination.js";
import { createZodDto } from "../../../common/pipes/zod-validation.pipe.js";
import { PaymentsService } from "../payments.service.js";
import { PlansService } from "../plans.service.js";
import { ReceiptsService } from "../receipts.service.js";
import { CommerceAdminService } from "./commerce-admin.service.js";

class PlanDto extends createZodDto(planInputSchema) {}
class PlanUpdateDto extends createZodDto(planUpdateSchema) {}
class OrdersQueryDto extends createZodDto(ordersQuerySchema) {}
class PageQueryDto extends createZodDto(
  z.object({
    q: z.string().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  }),
) {}
class GrantDto extends createZodDto(grantSubscriptionSchema) {}
class ExtendDto extends createZodDto(extendSubscriptionSchema) {}
class RevokeDto extends createZodDto(z.object({ note: z.string().trim().min(3).max(500) })) {}
class RefundDto extends createZodDto(createRefundSchema) {}

@AdminController("commerce")
export class CommerceAdminController {
  constructor(
    private readonly admin: CommerceAdminService,
    private readonly plans: PlansService,
    private readonly payments: PaymentsService,
    private readonly receipts: ReceiptsService,
  ) {}

  @Get("stats")
  @RequirePermissions("orders.read")
  stats() {
    return this.admin.stats();
  }

  @Get("plans")
  @RequirePermissions("plans.manage")
  listPlans() {
    return this.plans.adminList();
  }

  @Post("plans")
  @RequirePermissions("plans.manage")
  @Audit("plan.create", "plan")
  async createPlan(@Body() dto: PlanDto, @Req() req: Request) {
    const plan = await this.plans.create(dto);
    setAudit(req, { entityId: plan.id, after: plan });
    return plan;
  }

  @Patch("plans/:id")
  @RequirePermissions("plans.manage")
  @Audit("plan.update", "plan")
  async updatePlan(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: PlanUpdateDto,
    @Req() req: Request,
  ) {
    const r = await this.plans.update(id, dto);
    setAudit(req, { entityId: id, ...r });
    return r.after;
  }

  @Get("orders")
  @RequirePermissions("orders.read")
  async orders(@Query() q: OrdersQueryDto) {
    const { items, total } = await this.admin.orders(q);
    return new Paginated(items, total, q);
  }

  @Get("orders/:id")
  @RequirePermissions("orders.read")
  order(@Param("id", ParseUUIDPipe) id: string) {
    return this.admin.order(id);
  }

  @Get("orders/:id/receipt.pdf")
  @RequirePermissions("orders.read")
  async receipt(@Param("id", ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response) {
    const { filename, buffer } = await this.receipts.pdf(id);
    res.setHeader("Cache-Control", "private, no-store");
    return new StreamableFile(buffer, {
      type: "application/pdf",
      disposition: `attachment; filename="${filename}"`,
    });
  }

  @Get("subscriptions")
  @RequirePermissions("orders.read")
  async subscriptions(@Query() q: PageQueryDto) {
    const { items, total } = await this.admin.subscriptions(q);
    return new Paginated(items, total, q);
  }

  @Post("subscriptions")
  @RequirePermissions("plans.manage")
  @Audit("subscription.grant", "subscription")
  async grant(@CurrentAdmin() actor: AdminPrincipal, @Body() dto: GrantDto, @Req() req: Request) {
    const sub = await this.admin.grant(actor.userId, dto);
    setAudit(req, { entityId: sub.id, after: sub });
    return sub;
  }

  @Post("subscriptions/:id/extend")
  @HttpCode(200)
  @RequirePermissions("plans.manage")
  @Audit("subscription.extend", "subscription")
  async extend(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ExtendDto,
    @Req() req: Request,
  ) {
    const r = await this.admin.extend(id, dto.days, dto.note);
    setAudit(req, { entityId: id, ...r });
    return r.after;
  }

  @Post("subscriptions/:id/revoke")
  @HttpCode(200)
  @RequirePermissions("plans.manage")
  @Audit("subscription.revoke", "subscription")
  async revoke(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: RevokeDto,
    @Req() req: Request,
  ) {
    const r = await this.admin.revoke(id, dto.note);
    setAudit(req, { entityId: id, ...r });
    return r.after;
  }

  @Get("refunds")
  @RequirePermissions("orders.read")
  async refunds(@Query() q: PageQueryDto) {
    const { items, total } = await this.admin.refunds(q);
    return new Paginated(items, total, q);
  }

  @Post("refunds")
  @RequirePermissions("refunds.create")
  @Audit("refund.create", "order")
  async refund(@CurrentAdmin() actor: AdminPrincipal, @Body() dto: RefundDto, @Req() req: Request) {
    const refund = await this.payments.refund(dto.orderId, dto.reason, actor.userId);
    setAudit(req, {
      entityId: dto.orderId,
      after: { refundId: refund.id, amountPaise: refund.amountPaise, reason: dto.reason },
    });
    return refund;
  }
}

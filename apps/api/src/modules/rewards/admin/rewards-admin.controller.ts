import {
  Body,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from "@nestjs/common";
import {
  affiliateInputSchema,
  affiliateUpdateSchema,
  pointsAdjustSchema,
  referralDecisionSchema,
  referralsQuerySchema,
  rewardSettingsUpdateSchema,
} from "@repo/types";
import { type Request } from "express";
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
import { AffiliatesService } from "../affiliates.service.js";
import { PointsService } from "../points.service.js";
import { ReferralsService } from "../referrals.service.js";
import { SettingsService } from "../settings.service.js";

class ReferralsQueryDto extends createZodDto(referralsQuerySchema) {}
class DecisionDto extends createZodDto(referralDecisionSchema) {}
class AffiliateDto extends createZodDto(affiliateInputSchema) {}
class AffiliateUpdateDto extends createZodDto(affiliateUpdateSchema) {}
class AdjustDto extends createZodDto(pointsAdjustSchema) {}
class LookupDto extends createZodDto(
  z.object({
    user: z.string().trim().min(3).max(254),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  }),
) {}
class SettingsDto extends createZodDto(rewardSettingsUpdateSchema) {}

@AdminController("rewards")
export class RewardsAdminController {
  constructor(
    private readonly referrals: ReferralsService,
    private readonly affiliates: AffiliatesService,
    private readonly points: PointsService,
    private readonly settings: SettingsService,
  ) {}

  // ---- referrals ----

  @Get("referrals")
  @RequirePermissions("referrals.approve")
  async listReferrals(@Query() q: ReferralsQueryDto) {
    const { items, total } = await this.referrals.adminList(q);
    return new Paginated(items, total, q);
  }

  @Post("referrals/:id/approve")
  @HttpCode(200)
  @RequirePermissions("referrals.approve")
  @Audit("referral.approve", "referral")
  async approve(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: DecisionDto,
    @CurrentAdmin() admin: AdminPrincipal,
    @Req() req: Request,
  ) {
    const r = await this.referrals.approve(id, admin.userId, dto.note);
    setAudit(req, {
      entityId: id,
      before: r.before,
      after: { status: r.after.status, reason: dto.note },
    });
    return r.after;
  }

  @Post("referrals/:id/reject")
  @HttpCode(200)
  @RequirePermissions("referrals.approve")
  @Audit("referral.reject", "referral")
  async reject(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: DecisionDto,
    @CurrentAdmin() admin: AdminPrincipal,
    @Req() req: Request,
  ) {
    const r = await this.referrals.reject(id, admin.userId, dto.note);
    setAudit(req, {
      entityId: id,
      before: r.before,
      after: { status: r.after.status, reason: dto.note },
    });
    return r.after;
  }

  // ---- affiliates ----

  @Get("affiliates")
  @RequirePermissions("affiliates.manage")
  listAffiliates() {
    return this.affiliates.list();
  }

  @Post("affiliates")
  @RequirePermissions("affiliates.manage")
  @Audit("affiliate.create", "affiliate")
  async createAffiliate(@Body() dto: AffiliateDto, @Req() req: Request) {
    const a = await this.affiliates.create(dto);
    // Keys containing "code" are redacted in audit logs; keep it readable in a label.
    setAudit(req, { entityId: a.id, after: { ...a, label: `${a.name} · ${a.code}` } });
    return a;
  }

  @Patch("affiliates/:id")
  @RequirePermissions("affiliates.manage")
  @Audit("affiliate.update", "affiliate")
  async updateAffiliate(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: AffiliateUpdateDto,
    @Req() req: Request,
  ) {
    const r = await this.affiliates.update(id, dto);
    setAudit(req, { entityId: id, ...r });
    return r.after;
  }

  // ---- points ----

  @Get("points")
  @RequirePermissions("points.adjust")
  async lookup(@Query() q: LookupDto) {
    const r = await this.points.adminLookup(q.user, q.page, q.pageSize);
    return {
      user: r.user,
      summary: r.summary,
      history: {
        data: r.history.items,
        total: r.history.total,
        page: q.page,
        pageSize: q.pageSize,
      },
    };
  }

  @Post("points/adjust")
  @RequirePermissions("points.adjust")
  @Audit("points.adjust", "user")
  async adjust(@Body() dto: AdjustDto, @CurrentAdmin() admin: AdminPrincipal, @Req() req: Request) {
    const r = await this.points.adjust(admin.userId, dto);
    setAudit(req, {
      entityId: r.user.id,
      after: { points: dto.points, balance: r.balance, reason: dto.note },
    });
    return { balance: r.balance, transactionId: r.transaction?.id ?? null };
  }

  // ---- settings ----

  @Get("settings")
  @RequirePermissions("settings.manage")
  getSettings() {
    return this.settings.rewards();
  }

  @Put("settings")
  @RequirePermissions("settings.manage")
  @Audit("settings.update", "settings")
  async updateSettings(
    @Body() dto: SettingsDto,
    @CurrentAdmin() admin: AdminPrincipal,
    @Req() req: Request,
  ) {
    const before = await this.settings.rewards();
    const after = await this.settings.updateRewards(dto, admin.userId);
    setAudit(req, { entityId: "rewards", before, after });
    return after;
  }
}

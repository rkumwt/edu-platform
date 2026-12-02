import {
  Body,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Req,
} from "@nestjs/common";
import { changeAdminRoleSchema, createInviteSchema, examScopesSchema } from "@repo/types";
import { type Request } from "express";
import { createZodDto } from "../../../common/pipes/zod-validation.pipe.js";
import { type AdminPrincipal } from "../access/admin-principal.js";
import { AdminController, Audit, CurrentAdmin, RequirePermissions } from "../access/decorators.js";
import { setAudit } from "../audit/audit.service.js";
import { AdminsService } from "./admins.service.js";

class InviteDto extends createZodDto(createInviteSchema) {}
class RoleDto extends createZodDto(changeAdminRoleSchema) {}
class ScopesDto extends createZodDto(examScopesSchema) {}

@AdminController("admins")
@RequirePermissions("admins.manage")
export class AdminsController {
  constructor(private readonly admins: AdminsService) {}

  @Get()
  list() {
    return this.admins.list();
  }

  @Get("invites")
  invites() {
    return this.admins.listInvites();
  }

  @Post("invites")
  @Audit("admin.invite", "admin_invite")
  async invite(@CurrentAdmin() actor: AdminPrincipal, @Body() dto: InviteDto, @Req() req: Request) {
    const result = await this.admins.invite(actor, dto);
    setAudit(req, {
      entityId: result.id,
      after: { email: dto.email, roleId: dto.roleId, examIds: dto.examIds },
    });
    return result;
  }

  @Delete("invites/:id")
  @HttpCode(204)
  @Audit("admin.invite_revoked", "admin_invite")
  revokeInvite(@Param("id", ParseUUIDPipe) id: string) {
    return this.admins.revokeInvite(id);
  }

  @Patch(":userId/role")
  @Audit("admin.role_changed", "admin")
  async changeRole(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Body() dto: RoleDto,
    @Req() req: Request,
  ) {
    setAudit(req, {
      entityId: userId,
      ...(await this.admins.changeRole(actor, userId, dto.roleId)),
    });
    return { updated: true };
  }

  @Put(":userId/exam-scopes")
  @Audit("admin.exam_scopes_changed", "admin")
  async scopes(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Body() dto: ScopesDto,
    @Req() req: Request,
  ) {
    setAudit(req, {
      entityId: userId,
      ...(await this.admins.setExamScopes(actor, userId, dto.examIds)),
    });
    return { updated: true };
  }

  @Post(":userId/deactivate")
  @HttpCode(200)
  @Audit("admin.deactivated", "admin")
  async deactivate(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param("userId", ParseUUIDPipe) userId: string,
  ) {
    await this.admins.deactivate(actor, userId);
    return { deactivated: true };
  }

  @Post(":userId/reactivate")
  @HttpCode(200)
  @Audit("admin.reactivated", "admin")
  async reactivate(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param("userId", ParseUUIDPipe) userId: string,
  ) {
    await this.admins.reactivate(actor, userId);
    return { reactivated: true };
  }
}

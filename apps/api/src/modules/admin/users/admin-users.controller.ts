import { Body, Delete, Get, HttpCode, Param, Patch, Post, Query, Req } from "@nestjs/common";
import {
  adminUsersQuerySchema,
  adminUserUpdateSchema,
  hideProfileSchema,
  reservedUsernameSchema,
} from "@repo/types";
import { type Request } from "express";
import { Paginated } from "../../../common/pagination/pagination.js";
import { createZodDto } from "../../../common/pipes/zod-validation.pipe.js";
import { type AdminPrincipal } from "../access/admin-principal.js";
import { AdminController, Audit, CurrentAdmin, RequirePermissions } from "../access/decorators.js";
import { setAudit } from "../audit/audit.service.js";
import { AdminUsersService } from "./admin-users.service.js";

class UsersQueryDto extends createZodDto(adminUsersQuerySchema) {}
class UserUpdateDto extends createZodDto(adminUserUpdateSchema) {}
class HideProfileDto extends createZodDto(hideProfileSchema) {}

@AdminController("users")
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  @RequirePermissions("users.read")
  async list(@Query() q: UsersQueryDto) {
    const { items, total } = await this.users.list(q);
    return new Paginated(items, total, q);
  }

  @Get(":publicId")
  @RequirePermissions("users.read")
  detail(@Param("publicId") publicId: string) {
    return this.users.detail(publicId);
  }

  @Patch(":publicId")
  @RequirePermissions("users.update")
  @Audit("user.update", "user")
  async update(
    @Param("publicId") publicId: string,
    @Body() dto: UserUpdateDto,
    @Req() req: Request,
  ) {
    const r = await this.users.update(publicId, dto);
    setAudit(req, { entityId: r.id, before: r.before, after: r.after });
    return this.users.detail(publicId);
  }

  @Post(":publicId/profile-visibility")
  @HttpCode(200)
  @RequirePermissions("users.update")
  @Audit("user.profile_visibility", "user")
  async profileVisibility(
    @Param("publicId") publicId: string,
    @Body() dto: HideProfileDto,
    @CurrentAdmin() admin: AdminPrincipal,
    @Req() req: Request,
  ) {
    const r = await this.users.setProfileHidden(publicId, dto.hidden, dto.reason, admin.userId);
    setAudit(req, {
      action: dto.hidden ? "user.profile_hide" : "user.profile_unhide",
      entityId: r.id,
      before: r.before,
      after: r.after,
    });
    return this.users.detail(publicId);
  }

  @Post(":publicId/block")
  @HttpCode(200)
  @RequirePermissions("users.update")
  @Audit("user.block", "user")
  async block(@Param("publicId") publicId: string, @Req() req: Request) {
    const r = await this.users.setBlocked(publicId, true);
    setAudit(req, { entityId: r.id, before: r.before, after: r.after });
    return { blocked: true };
  }

  @Post(":publicId/unblock")
  @HttpCode(200)
  @RequirePermissions("users.update")
  @Audit("user.unblock", "user")
  async unblock(@Param("publicId") publicId: string, @Req() req: Request) {
    const r = await this.users.setBlocked(publicId, false);
    setAudit(req, { entityId: r.id, before: r.before, after: r.after });
    return { blocked: false };
  }
}

class ReservedDto extends createZodDto(reservedUsernameSchema) {}

/** Usernames students can't pick (routes, staff-looking names, …). */
@AdminController("reserved-usernames")
export class ReservedUsernamesController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  @RequirePermissions("users.update")
  list(@Query("q") q?: string) {
    return this.users.listReserved(q?.slice(0, 40));
  }

  @Post()
  @RequirePermissions("users.update")
  @Audit("reserved_username.add", "reserved_username")
  async add(@Body() dto: ReservedDto, @Req() req: Request) {
    const r = await this.users.addReserved(dto.name);
    setAudit(req, { entityId: r.name, after: r });
    return r;
  }

  @Delete(":name")
  @HttpCode(204)
  @RequirePermissions("users.update")
  @Audit("reserved_username.remove", "reserved_username")
  async remove(@Param("name") name: string, @Req() req: Request) {
    await this.users.removeReserved(name.toLowerCase());
    setAudit(req, { entityId: name.toLowerCase() });
  }
}

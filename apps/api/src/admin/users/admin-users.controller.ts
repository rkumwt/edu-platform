import { Body, Get, HttpCode, Param, Patch, Post, Query, Req } from "@nestjs/common";
import { adminUsersQuerySchema, adminUserUpdateSchema } from "@repo/types";
import { type Request } from "express";
import { Paginated } from "../../common/pagination/pagination.js";
import { createZodDto } from "../../common/pipes/zod-validation.pipe.js";
import { AdminController, Audit, RequirePermissions } from "../access/decorators.js";
import { setAudit } from "../audit/audit.service.js";
import { AdminUsersService } from "./admin-users.service.js";

class UsersQueryDto extends createZodDto(adminUsersQuerySchema) {}
class UserUpdateDto extends createZodDto(adminUserUpdateSchema) {}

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

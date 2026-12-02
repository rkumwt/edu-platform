import {
  Body,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from "@nestjs/common";
import { roleInputSchema, roleUpdateSchema } from "@repo/types";
import { type Request } from "express";
import { createZodDto } from "../../../common/pipes/zod-validation.pipe.js";
import { type AdminPrincipal } from "../access/admin-principal.js";
import { AdminController, Audit, CurrentAdmin, RequirePermissions } from "../access/decorators.js";
import { setAudit } from "../audit/audit.service.js";
import { RolesService } from "./roles.service.js";

class RoleDto extends createZodDto(roleInputSchema) {}
class RoleUpdateDto extends createZodDto(roleUpdateSchema) {}

@AdminController("roles")
@RequirePermissions("admins.manage")
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get()
  list() {
    return this.roles.list();
  }

  @Get("permissions")
  permissions() {
    return this.roles.permissions();
  }

  @Get(":id")
  get(@Param("id", ParseUUIDPipe) id: string) {
    return this.roles.get(id);
  }

  @Post()
  @Audit("role.create", "role")
  async create(@CurrentAdmin() actor: AdminPrincipal, @Body() dto: RoleDto, @Req() req: Request) {
    const role = await this.roles.create(actor, dto);
    setAudit(req, { entityId: role.id, after: role });
    return role;
  }

  @Patch(":id")
  @Audit("role.update", "role")
  async update(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: RoleUpdateDto,
    @Req() req: Request,
  ) {
    const { before, after } = await this.roles.update(actor, id, dto);
    setAudit(req, { entityId: id, before, after });
    return after;
  }

  @Delete(":id")
  @HttpCode(204)
  @Audit("role.delete", "role")
  async remove(
    @CurrentAdmin() actor: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    setAudit(req, { entityId: id, before: await this.roles.remove(actor, id) });
  }
}

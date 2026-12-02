import { Module } from "@nestjs/common";
import { UsersModule } from "../users/users.module.js";
import { AdminAccessModule } from "./access/admin-access.module.js";
import { AdminExamsController } from "./admin-exams.controller.js";
import { AdminsController } from "./admins/admins.controller.js";
import { AdminsService } from "./admins/admins.service.js";
import { AuditLogsController } from "./audit/audit-logs.controller.js";
import { AdminAuthController } from "./auth/admin-auth.controller.js";
import { AdminAuthService } from "./auth/admin-auth.service.js";
import { RolesController } from "./roles/roles.controller.js";
import { RolesService } from "./roles/roles.service.js";
import {
  AdminUsersController,
  ReservedUsernamesController,
} from "./users/admin-users.controller.js";
import { AdminUsersService } from "./users/admin-users.service.js";

/** Everything under /api/v1/admin/* that belongs to administration itself. */
@Module({
  imports: [UsersModule, AdminAccessModule],
  controllers: [
    AdminAuthController,
    AdminsController,
    RolesController,
    AdminUsersController,
    ReservedUsernamesController,
    AuditLogsController,
    AdminExamsController,
  ],
  providers: [AdminAuthService, AdminsService, RolesService, AdminUsersService],
  exports: [AdminsService],
})
export class AdminModule {}

import { Module } from "@nestjs/common";
import { UsersModule } from "../users/users.module.js";
import { AdminAuthGuard } from "./access/admin-auth.guard.js";
import { AdminCookies } from "./access/admin-cookies.js";
import { AdminJwtStrategy } from "./access/admin-jwt.strategy.js";
import { PermissionsGuard } from "./access/permissions.guard.js";
import { AdminExamsController } from "./admin-exams.controller.js";
import { AdminsController } from "./admins/admins.controller.js";
import { AdminsService } from "./admins/admins.service.js";
import { AuditLogsController } from "./audit/audit-logs.controller.js";
import { AuditInterceptor } from "./audit/audit.interceptor.js";
import { AuditService } from "./audit/audit.service.js";
import { AdminAuthController } from "./auth/admin-auth.controller.js";
import { AdminAuthService } from "./auth/admin-auth.service.js";
import { RolesController } from "./roles/roles.controller.js";
import { RolesService } from "./roles/roles.service.js";
import { AdminUsersController } from "./users/admin-users.controller.js";
import { AdminUsersService } from "./users/admin-users.service.js";

/** Everything under /api/v1/admin/*. */
@Module({
  imports: [UsersModule],
  controllers: [
    AdminAuthController,
    AdminsController,
    RolesController,
    AdminUsersController,
    AuditLogsController,
    AdminExamsController,
  ],
  providers: [
    AdminJwtStrategy,
    AdminAuthGuard,
    PermissionsGuard,
    AdminCookies,
    AuditService,
    AuditInterceptor,
    AdminAuthService,
    AdminsService,
    RolesService,
    AdminUsersService,
  ],
  exports: [AdminsService, AuditService],
})
export class AdminModule {}

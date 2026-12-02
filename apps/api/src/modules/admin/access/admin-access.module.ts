import { Global, Module } from "@nestjs/common";
import { AuditInterceptor } from "../audit/audit.interceptor.js";
import { AuditService } from "../audit/audit.service.js";
import { AdminAuthGuard } from "./admin-auth.guard.js";
import { AdminCookies } from "./admin-cookies.js";
import { AdminJwtStrategy } from "./admin-jwt.strategy.js";
import { PermissionsGuard } from "./permissions.guard.js";

/**
 * What every @AdminController needs, available app-wide: feature modules
 * (content, later commerce) declare admin controllers without importing
 * the whole AdminModule.
 */
@Global()
@Module({
  providers: [
    AdminJwtStrategy,
    AdminAuthGuard,
    PermissionsGuard,
    AuditService,
    AuditInterceptor,
    AdminCookies,
  ],
  exports: [AdminAuthGuard, PermissionsGuard, AuditService, AuditInterceptor, AdminCookies],
})
export class AdminAccessModule {}

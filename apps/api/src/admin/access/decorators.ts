import {
  applyDecorators,
  Controller,
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { type PermissionKey } from "@repo/types";
import { type Request } from "express";
import { AuditInterceptor } from "../audit/audit.interceptor.js";
import { type AdminPrincipal } from "./admin-principal.js";
import { AdminAuthGuard } from "./admin-auth.guard.js";
import { PermissionsGuard } from "./permissions.guard.js";

import { AUDIT_ACTION, IS_ADMIN_PUBLIC, IS_ADMIN_ROUTE, REQUIRED_PERMISSIONS } from "./metadata.js";

/**
 * `@AdminController("roles")` = a controller under /api/v1/admin/roles that
 * requires an admin session (password + TOTP), checks @RequirePermissions,
 * and writes an audit log entry for every successful non-GET request.
 * The student JwtAuthGuard ignores these routes.
 */
export function AdminController(path: string) {
  return applyDecorators(
    Controller(`admin/${path}`.replace(/\/$/, "")),
    SetMetadata(IS_ADMIN_ROUTE, true),
    UseGuards(AdminAuthGuard, PermissionsGuard),
    UseInterceptors(AuditInterceptor),
    ApiTags(`admin/${path || "root"}`),
  );
}

/** Admin routes reachable before sign-in completes (login, invite acceptance). */
export const AdminPublic = () => SetMetadata(IS_ADMIN_PUBLIC, true);

/** Admin must hold ALL listed permissions. */
export const RequirePermissions = (...permissions: PermissionKey[]) =>
  SetMetadata(REQUIRED_PERMISSIONS, permissions);

/** Names the audit entry, e.g. @Audit("role.update", "role"). Defaults to "METHOD /path". */
export const Audit = (action: string, entityType?: string) =>
  SetMetadata(AUDIT_ACTION, { action, entityType });

export const CurrentAdmin = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AdminPrincipal => {
    const admin = ctx.switchToHttp().getRequest<Request & { admin?: AdminPrincipal }>().admin;
    if (!admin) throw new Error("CurrentAdmin used on a route without admin authentication");
    return admin;
  },
);

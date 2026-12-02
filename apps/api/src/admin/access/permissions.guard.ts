import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { type PermissionKey } from "@repo/types";
import { type Request } from "express";
import { type AdminPrincipal } from "./admin-principal.js";
import { IS_ADMIN_PUBLIC, REQUIRED_PERMISSIONS } from "./metadata.js";

export function hasPermissions(
  admin: Pick<AdminPrincipal, "permissions">,
  required: readonly PermissionKey[],
): boolean {
  return required.every((p) => admin.permissions.has(p));
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_ADMIN_PUBLIC, targets)) return true;
    const required =
      this.reflector.getAllAndMerge<PermissionKey[]>(REQUIRED_PERMISSIONS, targets) ?? [];
    const admin = context.switchToHttp().getRequest<Request & { admin?: AdminPrincipal }>().admin;
    if (!admin) return false;
    if (!hasPermissions(admin, required)) {
      throw new ForbiddenException({
        code: "MISSING_PERMISSION",
        message: "You don't have permission to do this",
        details: { required: required.filter((p) => !admin.permissions.has(p)) },
      });
    }
    return true;
  }
}

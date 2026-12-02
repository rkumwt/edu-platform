import { ConflictException, ForbiddenException } from "@nestjs/common";
import { type PermissionKey, SUPER_ADMIN_ROLE } from "@repo/types";
import { type PrismaService } from "../../../prisma/prisma.service.js";
import { type AdminPrincipal } from "./admin-principal.js";

/**
 * Privilege-escalation rules shared by admins/roles services:
 * - nobody can change their own role, exam scopes or status
 * - nobody can edit a role they hold
 * - nobody can hand out a permission they don't have themselves
 * - the last active Super Admin can't be demoted or deactivated
 */
export function assertNotSelf(actor: AdminPrincipal, targetUserId: string, what: string): void {
  if (actor.userId === targetUserId) {
    throw new ForbiddenException({
      code: "CANNOT_CHANGE_SELF",
      message: `You can't change your own ${what}`,
    });
  }
}

export function assertCanGrant(actor: AdminPrincipal, permissions: readonly string[]): void {
  const missing = permissions.filter((p) => !actor.permissions.has(p as PermissionKey));
  if (missing.length) {
    throw new ForbiddenException({
      code: "CANNOT_GRANT",
      message: "You can't grant permissions you don't have",
      details: { missing },
    });
  }
}

export async function rolePermissionKeys(
  prisma: PrismaService,
  roleId: string,
): Promise<{ name: string; isSystem: boolean; keys: string[] }> {
  const role = await prisma.role.findUniqueOrThrow({
    where: { id: roleId },
    include: { permissions: { include: { permission: { select: { key: true } } } } },
  });
  return {
    name: role.name,
    isSystem: role.isSystem,
    keys: role.permissions.map((p) => p.permission.key),
  };
}

export async function assertNotLastSuperAdmin(
  prisma: PrismaService,
  targetUserId: string,
): Promise<void> {
  const target = await prisma.adminProfile.findUnique({
    where: { userId: targetUserId },
    include: { role: true },
  });
  if (
    !target ||
    target.status !== "active" ||
    target.role.name !== SUPER_ADMIN_ROLE ||
    !target.role.isSystem
  )
    return;
  const activeSupers = await prisma.adminProfile.count({
    where: { status: "active", role: { name: SUPER_ADMIN_ROLE, isSystem: true } },
  });
  if (activeSupers <= 1) {
    throw new ConflictException({
      code: "LAST_SUPER_ADMIN",
      message: "There must always be at least one active Super Admin",
    });
  }
}

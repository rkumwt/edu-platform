import { PERMISSIONS, SYSTEM_ROLES } from "@repo/types";
import { type Seeder } from "../seeder.js";

/**
 * Keeps the permissions table and the built-in roles in sync with
 * @repo/types. Runs on every seed: new permission keys appear, and system
 * roles get exactly their defined permissions (custom roles are untouched).
 * Permissions removed from code are left in the table (with their grants)
 * until a migration cleans them up deliberately.
 */
export const permissionsAndRolesSeeder: Seeder = {
  name: "permissions-and-roles",
  async run({ prisma, log }) {
    for (const [key, def] of Object.entries(PERMISSIONS)) {
      await prisma.permission.upsert({
        where: { key },
        create: { key, group: def.group, description: def.description },
        update: { group: def.group, description: def.description },
      });
    }
    const permissionIds = new Map(
      (await prisma.permission.findMany({ select: { id: true, key: true } })).map((p) => [
        p.key,
        p.id,
      ]),
    );

    for (const [name, def] of Object.entries(SYSTEM_ROLES)) {
      const role = await prisma.role.upsert({
        where: { name },
        create: { name, description: def.description, isSystem: true },
        update: { description: def.description, isSystem: true },
      });
      await prisma.$transaction([
        prisma.rolePermission.deleteMany({ where: { roleId: role.id } }),
        prisma.rolePermission.createMany({
          data: def.permissions.map((key) => ({
            roleId: role.id,
            permissionId: permissionIds.get(key)!,
          })),
        }),
      ]);
    }
    log(
      `${Object.keys(PERMISSIONS).length} permissions, ${Object.keys(SYSTEM_ROLES).length} system roles synced`,
    );
  },
};

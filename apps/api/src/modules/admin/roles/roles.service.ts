import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../../../prisma/prisma.service.js";
import { uniqueTarget } from "../../../prisma/prisma-errors.js";
import { type AdminPrincipal } from "../access/admin-principal.js";
import { assertCanGrant } from "../access/admin-rules.js";

interface RoleInput {
  name?: string;
  description?: string | null;
  permissions?: string[];
}

@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const roles = await this.prisma.role.findMany({
      include: {
        permissions: { include: { permission: { select: { key: true } } } },
        _count: { select: { admins: true } },
      },
      orderBy: [{ isSystem: "desc" }, { name: "asc" }],
    });
    return roles.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      isSystem: r.isSystem,
      permissions: r.permissions.map((p) => p.permission.key).sort(),
      adminCount: r._count.admins,
    }));
  }

  /** The permission catalog, grouped as defined in @repo/types. */
  async permissions() {
    return this.prisma.permission.findMany({
      select: { key: true, group: true, description: true },
      orderBy: [{ group: "asc" }, { key: "asc" }],
    });
  }

  async get(id: string) {
    const role = (await this.list()).find((r) => r.id === id);
    if (!role) throw new NotFoundException({ code: "ROLE_NOT_FOUND", message: "Role not found" });
    return role;
  }

  async create(
    actor: AdminPrincipal,
    input: Required<Pick<RoleInput, "name" | "permissions">> & RoleInput,
  ) {
    assertCanGrant(actor, input.permissions);
    const ids = await this.permissionIds(input.permissions);
    try {
      const role = await this.prisma.role.create({
        data: {
          name: input.name,
          description: input.description ?? null,
          permissions: { create: ids.map((permissionId) => ({ permissionId })) },
        },
      });
      return this.get(role.id);
    } catch (err) {
      if (uniqueTarget(err)?.includes("name")) throw roleNameTaken();
      throw err;
    }
  }

  /**
   * System roles are defined in code. You can't edit a role you hold
   * (that would let you raise your own permissions), nor add permissions
   * you don't have.
   */
  async update(actor: AdminPrincipal, id: string, input: RoleInput) {
    const before = await this.get(id);
    if (before.isSystem)
      throw new ForbiddenException({
        code: "SYSTEM_ROLE",
        message: "Built-in roles can't be edited",
      });
    if (actor.roleId === id)
      throw new ForbiddenException({
        code: "CANNOT_CHANGE_SELF",
        message: "You can't edit your own role",
      });
    assertCanGrant(actor, before.permissions); // can't edit a role above you
    if (input.permissions) assertCanGrant(actor, input.permissions);

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.role.update({
          where: { id },
          data: {
            ...(input.name ? { name: input.name } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
          },
        });
        if (input.permissions) {
          const ids = await this.permissionIds(input.permissions);
          await tx.rolePermission.deleteMany({ where: { roleId: id } });
          await tx.rolePermission.createMany({
            data: ids.map((permissionId) => ({ roleId: id, permissionId })),
          });
        }
      });
    } catch (err) {
      if (uniqueTarget(err)?.includes("name")) throw roleNameTaken();
      throw err;
    }
    return { before, after: await this.get(id) };
  }

  async remove(actor: AdminPrincipal, id: string) {
    const role = await this.get(id);
    if (role.isSystem)
      throw new ForbiddenException({
        code: "SYSTEM_ROLE",
        message: "Built-in roles can't be deleted",
      });
    assertCanGrant(actor, role.permissions);
    if (role.adminCount > 0)
      throw new ConflictException({
        code: "ROLE_IN_USE",
        message: "Move the admins in this role to another role first",
      });
    await this.prisma.role.delete({ where: { id } });
    return role;
  }

  private async permissionIds(keys: string[]): Promise<string[]> {
    const unique = [...new Set(keys)];
    const rows = await this.prisma.permission.findMany({
      where: { key: { in: unique } },
      select: { id: true },
    });
    if (rows.length !== unique.length)
      throw new BadRequestException({ code: "INVALID_PERMISSION", message: "Unknown permission" });
    return rows.map((r) => r.id);
  }
}

const roleNameTaken = () =>
  new ConflictException({
    code: "ROLE_NAME_TAKEN",
    message: "A role with this name already exists",
  });

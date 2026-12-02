import { type PermissionKey } from "@repo/types";
import { type PrismaService } from "../../../prisma/prisma.service.js";
import { type AdminPrincipal } from "./admin-principal.js";
import { assertCanGrant, assertNotLastSuperAdmin, assertNotSelf } from "./admin-rules.js";

const actor = (perms: PermissionKey[], userId = "me"): AdminPrincipal => ({
  userId,
  sessionId: "s",
  email: "a@b.co",
  roleId: "r",
  roleName: "Admin",
  isSuperAdmin: false,
  permissions: new Set(perms),
  examIds: null,
});

describe("admin rules", () => {
  it("blocks changing yourself", () => {
    expect(() => assertNotSelf(actor([]), "me", "role")).toThrow(/own role/);
    expect(() => assertNotSelf(actor([]), "someone-else", "role")).not.toThrow();
  });

  it("blocks granting permissions you lack", () => {
    const a = actor(["users.read", "admins.manage"]);
    expect(() => assertCanGrant(a, ["users.read"])).not.toThrow();
    try {
      assertCanGrant(a, ["users.read", "settings.manage"]);
      expect.unreachable();
    } catch (err) {
      expect((err as { getResponse: () => unknown }).getResponse()).toMatchObject({
        code: "CANNOT_GRANT",
        details: { missing: ["settings.manage"] },
      });
    }
  });

  function prismaWith(target: unknown, activeSupers: number) {
    return {
      adminProfile: {
        findUnique: vi.fn().mockResolvedValue(target),
        count: vi.fn().mockResolvedValue(activeSupers),
      },
    } as unknown as PrismaService;
  }
  const superAdmin = { status: "active", role: { name: "Super Admin", isSystem: true } };

  it("protects the last active Super Admin", async () => {
    await expect(assertNotLastSuperAdmin(prismaWith(superAdmin, 1), "x")).rejects.toMatchObject({
      response: { code: "LAST_SUPER_ADMIN" },
    });
    await expect(assertNotLastSuperAdmin(prismaWith(superAdmin, 2), "x")).resolves.toBeUndefined();
  });

  it("ignores non-super or inactive targets", async () => {
    await expect(
      assertNotLastSuperAdmin(
        prismaWith({ ...superAdmin, role: { name: "Admin", isSystem: true } }, 1),
        "x",
      ),
    ).resolves.toBeUndefined();
    await expect(
      assertNotLastSuperAdmin(prismaWith({ ...superAdmin, status: "deactivated" }, 1), "x"),
    ).resolves.toBeUndefined();
    await expect(assertNotLastSuperAdmin(prismaWith(null, 0), "x")).resolves.toBeUndefined();
  });
});

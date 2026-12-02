import { describe, expect, it } from "vitest";
import { PERMISSION_KEYS, SYSTEM_ROLES } from "./permissions.js";

describe("permissions", () => {
  it("Super Admin has every permission", () => {
    expect([...SYSTEM_ROLES["Super Admin"].permissions].sort()).toEqual(
      [...PERMISSION_KEYS].sort(),
    );
  });

  it("Admin has everything except admins and settings", () => {
    const admin = new Set(SYSTEM_ROLES.Admin.permissions);
    expect(admin.has("admins.manage")).toBe(false);
    expect(admin.has("settings.manage")).toBe(false);
    expect(admin.size).toBe(PERMISSION_KEYS.length - 2);
  });

  it("Content Manager can't publish", () => {
    expect(SYSTEM_ROLES["Content Manager"].permissions).toEqual(["content.manage"]);
  });

  it("system roles only use known keys", () => {
    for (const role of Object.values(SYSTEM_ROLES)) {
      for (const p of role.permissions) expect(PERMISSION_KEYS).toContain(p);
    }
  });
});

import { SYSTEM_ROLES } from "@repo/types";
import { describe, expect, it } from "vitest";
import { visibleNav } from "@/components/panel/nav";
import { decideAdminAccess } from "@/lib/route-access";
import { safeNext } from "@/lib/safe-path";

const labels = (perms: readonly string[]) =>
  visibleNav(perms).flatMap((s) => s.items.map((i) => i.label));

describe("admin navigation", () => {
  it("Content Manager sees only content items (plus dashboard/account)", () => {
    expect(labels(SYSTEM_ROLES["Content Manager"].permissions)).toEqual([
      "Dashboard",
      "Exam pages",
      "Subjects & topics",
      "Question bank",
      "Tests",
      "Notes",
      "PDFs",
      "Security",
    ]);
  });

  it("Support sees users but not administration", () => {
    const l = labels(SYSTEM_ROLES.Support.permissions);
    expect(l).toContain("Users");
    expect(l).not.toContain("Admins");
    expect(l).not.toContain("Subjects & topics");
  });

  it("Finance sees commerce, not content or administration", () => {
    const l = labels(SYSTEM_ROLES.Finance.permissions);
    expect(l).toEqual(
      expect.arrayContaining(["Plans", "Orders", "Subscriptions", "Refunds", "Points"]),
    );
    expect(l).not.toContain("Referral & points settings");
    expect(l).not.toContain("Leaderboards");
    expect(l).not.toContain("Reserved usernames");
    expect(l).not.toContain("Notifications");
    expect(l).not.toContain("Question bank");
    expect(l).not.toContain("Admins");
  });

  it("Admin can send notifications; Support can't", () => {
    expect(labels(SYSTEM_ROLES.Admin.permissions)).toContain("Notifications");
    expect(labels(SYSTEM_ROLES.Support.permissions)).not.toContain("Notifications");
  });

  it("Super Admin sees everything", () => {
    expect(labels(SYSTEM_ROLES["Super Admin"].permissions)).toEqual(
      expect.arrayContaining([
        "Admins",
        "Roles",
        "Users",
        "Reserved usernames",
        "Leaderboards",
        "Notifications",
        "Activity log",
        "Question bank",
      ]),
    );
  });
});

describe("admin route access", () => {
  it("sends signed-out admins to login, keeping the target", () => {
    expect(decideAdminAccess("/users", "?q=x", { access: false, hint: false })).toBe(
      "/login?next=%2Fusers%3Fq%3Dx",
    );
  });
  it("tries a silent refresh when only the hint cookie is left", () => {
    expect(decideAdminAccess("/roles", "", { access: false, hint: true })).toBe(
      "/refresh?next=%2Froles",
    );
  });
  it("leaves public pages open and skips login when signed in", () => {
    expect(decideAdminAccess("/invite", "?token=x", { access: false, hint: false })).toBeNull();
    expect(decideAdminAccess("/login", "", { access: true, hint: true })).toBe("/");
    expect(decideAdminAccess("/", "", { access: true, hint: true })).toBeNull();
  });
  it("rejects off-site next targets", () => {
    expect(safeNext("//evil.com")).toBe("/");
    expect(safeNext("/admins")).toBe("/admins");
  });
});

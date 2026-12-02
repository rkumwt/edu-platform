import { type ExecutionContext, ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { type PermissionKey } from "@repo/types";
import { assertExamAccess, canAccessExam, examScopeWhere } from "./exam-scope.js";
import { PermissionsGuard } from "./permissions.guard.js";

function ctx(admin: unknown): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => ({ admin }) }),
  } as unknown as ExecutionContext;
}

function guardRequiring(required: PermissionKey[]) {
  const reflector = new Reflector();
  vi.spyOn(reflector, "getAllAndOverride").mockReturnValue(false);
  vi.spyOn(reflector, "getAllAndMerge").mockReturnValue(required);
  return new PermissionsGuard(reflector);
}

describe("PermissionsGuard", () => {
  const admin = { permissions: new Set<PermissionKey>(["users.read", "content.manage"]) };

  it("allows when every required permission is held", () => {
    expect(guardRequiring(["users.read"]).canActivate(ctx(admin))).toBe(true);
    expect(guardRequiring([]).canActivate(ctx(admin))).toBe(true);
  });

  it("refuses with the missing permission listed", () => {
    try {
      guardRequiring(["users.read", "admins.manage"]).canActivate(ctx(admin));
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(ForbiddenException);
      expect((err as ForbiddenException).getResponse()).toMatchObject({
        code: "MISSING_PERMISSION",
        details: { required: ["admins.manage"] },
      });
    }
  });

  it("refuses when no admin is attached", () => {
    expect(guardRequiring([]).canActivate(ctx(undefined))).toBe(false);
  });
});

describe("exam scopes", () => {
  const all = { examIds: null };
  const scoped = { examIds: ["exam-a"] };

  it("null scope means all exams", () => {
    expect(canAccessExam(all, "anything")).toBe(true);
    expect(examScopeWhere(all)).toEqual({});
  });

  it("scoped admins only reach their exams", () => {
    expect(canAccessExam(scoped, "exam-a")).toBe(true);
    expect(canAccessExam(scoped, "exam-b")).toBe(false);
    expect(() => assertExamAccess(scoped, "exam-b")).toThrow(ForbiddenException);
    expect(examScopeWhere(scoped)).toEqual({ examId: { in: ["exam-a"] } });
  });
});

import { type PermissionKey } from "@repo/types";

/** The signed-in admin, attached to req.admin by AdminAuthGuard. */
export interface AdminPrincipal {
  userId: string;
  sessionId: string;
  email: string;
  roleId: string;
  roleName: string;
  isSuperAdmin: boolean;
  permissions: ReadonlySet<PermissionKey>;
  /** null = all exams; otherwise only these. */
  examIds: readonly string[] | null;
}

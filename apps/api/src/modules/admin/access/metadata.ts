// Reflect-metadata keys shared by admin decorators and guards (kept apart
// from decorators.ts so guards don't import each other in a cycle).
export const IS_ADMIN_ROUTE = "isAdminRoute";
export const IS_ADMIN_PUBLIC = "isAdminPublic";
export const REQUIRED_PERMISSIONS = "requiredPermissions";
export const AUDIT_ACTION = "auditAction";

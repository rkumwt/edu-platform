import { z } from "zod";
import { emailSchema, passwordSchema } from "./auth.js";
import { PERMISSION_KEYS, type PermissionKey } from "./permissions.js";

export const totpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, { message: "Enter the 6-digit code from your authenticator app" });

export const adminLoginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
export const adminOtpSchema = z.object({
  challengeToken: z.string().min(10),
  code: totpCodeSchema,
});

export const acceptInviteSchema = z.object({
  token: z.string().min(20).max(200),
  fullName: z.string().trim().min(2).max(80),
  password: passwordSchema,
});
export const twoFactorSetupSchema = z.object({ setupToken: z.string().min(10) });
export const twoFactorVerifySchema = z.object({
  setupToken: z.string().min(10),
  code: totpCodeSchema,
});

export const createInviteSchema = z.object({
  email: emailSchema,
  roleId: z.uuid(),
  /** Empty = access to all exams. */
  examIds: z.array(z.uuid()).max(50).default([]),
});

export const changeAdminRoleSchema = z.object({ roleId: z.uuid() });
export const examScopesSchema = z.object({ examIds: z.array(z.uuid()).max(50) });

const permissionKeySchema = z.enum(PERMISSION_KEYS as [PermissionKey, ...PermissionKey[]]);
export const roleInputSchema = z.object({
  name: z.string().trim().min(2).max(50),
  description: z.string().trim().max(200).nullable().default(null),
  permissions: z.array(permissionKeySchema).max(PERMISSION_KEYS.length),
});
export const roleUpdateSchema = roleInputSchema.partial();

export const adminChangePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordSchema,
  code: totpCodeSchema,
});

export const adminUsersQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(["active", "blocked", "deleted"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminUserUpdateSchema = z
  .object({
    fullName: z.string().trim().min(2).max(80),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z][a-z0-9_]{2,29}$/),
    email: emailSchema,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update" });

export const auditLogQuerySchema = z.object({
  adminUserId: z.uuid().optional(),
  action: z.string().trim().max(100).optional(),
  entityType: z.string().trim().max(50).optional(),
  entityId: z.string().trim().max(100).optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export type AdminStatus = "invited" | "active" | "deactivated";

/** `GET /admin/me` */
export interface AdminMeDto {
  userId: string;
  email: string;
  fullName: string;
  role: { id: string; name: string; isSystem: boolean };
  permissions: PermissionKey[];
  /** null = all exams */
  examIds: string[] | null;
  twoFactorEnabled: boolean;
  lastLoginAt: string | null;
}

/** Response of password/OTP steps that need another step. */
export type AdminLoginStep =
  { step: "otp"; challengeToken: string } | { step: "setup-2fa"; setupToken: string };

export interface TwoFactorSetupDto {
  secret: string;
  otpauthUrl: string;
  qrDataUrl: string;
}

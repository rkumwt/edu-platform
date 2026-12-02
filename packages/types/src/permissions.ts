/**
 * Every admin permission, defined once. The API seeds these into the
 * `permissions` table, guards routes with them, and the admin app uses them
 * to show/hide menu items. Add a key here + run `db:seed`; Super Admin gets
 * it automatically.
 */
export const PERMISSIONS = {
  "users.read": { group: "Users", description: "View student accounts" },
  "users.update": { group: "Users", description: "Edit, block and unblock students" },
  "content.manage": { group: "Content", description: "Create and edit notes, questions and tests" },
  "content.publish": { group: "Content", description: "Publish reviewed content" },
  "plans.manage": { group: "Commerce", description: "Create and edit plans and prices" },
  "orders.read": { group: "Commerce", description: "View orders and payments" },
  "refunds.create": { group: "Commerce", description: "Issue refunds" },
  "points.adjust": { group: "Rewards", description: "Manually adjust points balances" },
  "referrals.approve": { group: "Rewards", description: "Approve or reject flagged referrals" },
  "affiliates.manage": { group: "Rewards", description: "Manage affiliate promo codes" },
  "notifications.send": {
    group: "Engagement",
    description: "Send push notifications to students",
  },
  "audit.read": { group: "Administration", description: "View the admin activity log" },
  "admins.manage": {
    group: "Administration",
    description: "Invite admins, manage roles and admin access",
  },
  "settings.manage": { group: "Administration", description: "Change platform settings" },
} as const satisfies Record<string, { group: string; description: string }>;

export type PermissionKey = keyof typeof PERMISSIONS;
export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as PermissionKey[];

const all = PERMISSION_KEYS;
const except = (...keys: PermissionKey[]) => all.filter((k) => !keys.includes(k));

/**
 * Built-in roles (is_system = true). Their permissions are re-synced from
 * here on every seed and can't be edited in the UI; create a custom role
 * for anything else.
 */
export const SYSTEM_ROLES = {
  "Super Admin": { description: "Full access, including admins and settings", permissions: all },
  Admin: {
    description: "Everything except admins and platform settings",
    permissions: except("admins.manage", "settings.manage"),
  },
  "Content Manager": {
    description: "Creates content; cannot publish",
    permissions: ["content.manage"],
  },
  Support: {
    description: "Helps students with their accounts",
    permissions: ["users.read", "users.update", "orders.read"],
  },
  Finance: {
    description: "Orders, refunds and points",
    permissions: ["orders.read", "refunds.create", "points.adjust", "plans.manage"],
  },
} as const satisfies Record<string, { description: string; permissions: readonly PermissionKey[] }>;

export type SystemRoleName = keyof typeof SYSTEM_ROLES;
export const SUPER_ADMIN_ROLE: SystemRoleName = "Super Admin";

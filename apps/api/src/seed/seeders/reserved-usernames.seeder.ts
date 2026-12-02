import { type Seeder } from "../seeder.js";

/**
 * Names that collide with routes, look official, or could be used to
 * impersonate staff. Admins manage the list afterwards (Admin → Reserved usernames).
 */
export const RESERVED_USERNAMES = [
  "about",
  "account",
  "admin",
  "administrator",
  "api",
  "app",
  "auth",
  "billing",
  "blog",
  "contact",
  "dashboard",
  "docs",
  "edu",
  "exam",
  "exams",
  "faq",
  "help",
  "home",
  "info",
  "leaderboard",
  "login",
  "logout",
  "mail",
  "me",
  "mod",
  "moderator",
  "news",
  "notes",
  "null",
  "official",
  "owner",
  "payment",
  "payments",
  "pricing",
  "privacy",
  "profile",
  "register",
  "root",
  "rpsc",
  "rpx",
  "security",
  "settings",
  "signin",
  "signup",
  "staff",
  "static",
  "support",
  "system",
  "team",
  "terms",
  "test",
  "tests",
  "undefined",
  "user",
  "users",
  "verify",
  "www",
];

export const reservedUsernamesSeeder: Seeder = {
  name: "reserved-usernames",
  // Seeded once; afterwards admins manage the list (a removed name stays removed).
  once: true,
  async run({ prisma, log }) {
    const { count } = await prisma.reservedUsername.createMany({
      data: RESERVED_USERNAMES.map((name) => ({ name })),
      skipDuplicates: true,
    });
    log(`${count} new reserved usernames`);
  },
};

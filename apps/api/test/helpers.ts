import { type INestApplication } from "@nestjs/common";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { SettingsService } from "../src/modules/rewards/settings.service.js";
import { SeedService } from "../src/seed/seed.service.js";

const MAILPIT_API = "http://localhost:8025/api/v1";

/** Wipes user data (keeps migrations) and re-runs seeders. */
export async function resetDatabase(app: INestApplication): Promise<void> {
  const prisma = app.get(PrismaService);
  await prisma.$executeRawUnsafe(
    `TRUNCATE users, user_profiles, oauth_accounts, refresh_tokens, verification_tokens,
              user_target_exams, exams, reserved_usernames, seed_runs,
              roles, permissions, role_permissions, admin_profiles, admin_exam_scopes,
              admin_invites, audit_logs, subjects, topics, notes, files, questions, tests,
              test_questions, test_attempts, plans, orders, payments, payment_events,
              subscriptions, refunds, referrals, affiliates, point_transactions, settings,
              leaderboard_entries, user_stats, push_subscriptions, notification_preferences,
              notification_broadcasts, reminder_logs
              RESTART IDENTITY CASCADE`,
  );
  app.get(SettingsService, { strict: false }).clearCache();
  // SeedService belongs to the CLI module, not the HTTP app; build it directly.
  await new SeedService(prisma).run();
}

let counter = 0;
/** Unique address per call so Mailpit searches never see another test's mail. */
export function uniqueEmail(tag = "user"): string {
  return `${tag}-${Date.now()}-${++counter}@example.test`;
}

/**
 * Waits for an email to `to` (sent through the real queue → SMTP → Mailpit)
 * and returns the `token` query param of the first link in it.
 */
export async function tokenFromEmail(
  to: string,
  subjectIncludes: string,
  timeoutMs = 15_000,
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await fetch(`${MAILPIT_API}/search?query=${encodeURIComponent(`to:"${to}"`)}`);
    const { messages } = (await res.json()) as { messages: { ID: string; Subject: string }[] };
    const msg = messages.find((m) => m.Subject.includes(subjectIncludes));
    if (msg) {
      const full = (await (await fetch(`${MAILPIT_API}/message/${msg.ID}`)).json()) as {
        Text: string;
      };
      const match = /token=([A-Za-z0-9_-]+)/.exec(full.Text);
      if (match?.[1]) return match[1];
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`No "${subjectIncludes}" email for ${to} within ${timeoutMs}ms`);
}

/** Cookie value from a supertest response's Set-Cookie headers. */
export function cookieValue(
  setCookie: string | string[] | undefined,
  name: string,
): string | undefined {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  for (const c of list) {
    const [pair] = c.split(";");
    const [k, ...v] = (pair ?? "").split("=");
    if (k === name) return v.join("=");
  }
  return undefined;
}

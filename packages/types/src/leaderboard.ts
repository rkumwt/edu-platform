import { z } from "zod";
import { usernameSchema } from "./user.js";

export const LEADERBOARD_PERIODS = ["weekly", "monthly", "all_time"] as const;
export type LeaderboardPeriod = (typeof LEADERBOARD_PERIODS)[number];

export const leaderboardQuerySchema = z.object({
  period: z.enum(LEADERBOARD_PERIODS).default("weekly"),
  page: z.coerce.number().int().min(1).max(100).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

/** What a leaderboard row shows. Anonymous rows carry no name, link or district. */
export interface LeaderboardRowDto {
  rank: number;
  anonymous: boolean;
  displayName: string | null;
  /** Set only when the profile is public (link to /u/[username]). */
  username: string | null;
  avatarUrl: string | null;
  district: string | null;
  score: number;
  testsTaken: number;
}

export interface LeaderboardDto {
  exam: { slug: string; name: string; nameHi: string };
  period: LeaderboardPeriod;
  periodStart: string;
  /** When the leaderboard was last rebuilt (null = not yet computed). */
  computedAt: string | null;
  total: number;
  page: number;
  pageSize: number;
  rows: LeaderboardRowDto[];
}

/** Whitelisted public profile. Never email, phone, public id, payments or points. */
export interface PublicProfileDto {
  username: string;
  /** Private profiles return only username + isPrivate. */
  isPrivate: boolean;
  fullName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  qualification: string | null;
  district: string | null;
  memberSince: string | null;
  targetExams: { slug: string; name: string; nameHi: string }[];
  /** Null when the student hides scores. */
  exams:
    | {
        slug: string;
        name: string;
        nameHi: string;
        testsTaken: number;
        avgScore: number | null;
        accuracy: number | null;
        bestRank: number | null;
        currentStreak: number;
        ranks: Partial<Record<LeaderboardPeriod, { rank: number; total: number }>>;
      }[]
    | null;
  recentTests:
    | {
        title: string;
        examSlug: string;
        percent: number;
        rank: number;
        total: number;
        submittedAt: string;
      }[]
    | null;
}

export interface MyRankDto {
  exams: {
    slug: string;
    name: string;
    nameHi: string;
    ranks: Partial<Record<LeaderboardPeriod, { rank: number; total: number; score: number }>>;
    currentStreak: number;
  }[];
  computedAt: string | null;
}

export const hideProfileSchema = z.object({
  hidden: z.boolean(),
  reason: z.string().trim().min(3).max(500).optional(),
});

export const reservedUsernameSchema = z.object({ name: usernameSchema });

/**
 * Start of the current period in IST (UTC+5:30, no DST), returned as a UTC
 * instant. Weeks start on Monday.
 */
export function periodStart(period: LeaderboardPeriod, now: Date = new Date()): Date {
  if (period === "all_time") return new Date(0);
  const IST_MS = 330 * 60_000;
  const ist = new Date(now.getTime() + IST_MS); // wall-clock IST in UTC fields
  const y = ist.getUTCFullYear();
  const m = ist.getUTCMonth();
  const d = ist.getUTCDate();
  let start: number;
  if (period === "monthly") start = Date.UTC(y, m, 1);
  else {
    const dow = (ist.getUTCDay() + 6) % 7; // Monday = 0
    start = Date.UTC(y, m, d - dow);
  }
  return new Date(start - IST_MS);
}

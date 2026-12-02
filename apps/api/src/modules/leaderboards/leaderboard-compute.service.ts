import { Injectable, Logger } from "@nestjs/common";
import { LEADERBOARD_PERIODS, type LeaderboardPeriod, periodStart } from "@repo/types";
import { PrismaService } from "../../prisma/prisma.service.js";

const IST_MS = 330 * 60_000;

/** The periods to (re)build on each run: current ones, plus the previous week/month so their final standings include the last minutes. */
export function periodsToBuild(now: Date): { period: LeaderboardPeriod; start: Date }[] {
  const out: { period: LeaderboardPeriod; start: Date }[] = [];
  for (const period of LEADERBOARD_PERIODS) {
    const start = periodStart(period, now);
    out.push({ period, start });
    if (period !== "all_time")
      out.push({ period, start: periodStart(period, new Date(start.getTime() - 1)) });
  }
  return out;
}

/** Today's date in IST as YYYY-MM-DD. */
export const istToday = (now: Date) => new Date(now.getTime() + IST_MS).toISOString().slice(0, 10);

/**
 * Rebuilds leaderboards and per-exam stats from test_attempts. Pure SQL with
 * window functions: each board is replaced inside one transaction, so readers
 * never see a half-built board. The tables are derived data; this is the only
 * writer, which keeps a later move to Redis sorted sets contained here.
 *
 * Score = sum of percentage scores (negative clamped to 0) of ranked attempts
 * submitted in the period. Each test counts once (only first attempts are
 * ranked), so practising more tests climbs the board. Ties share a rank;
 * accuracy breaks them.
 */
@Injectable()
export class LeaderboardComputeService {
  private readonly logger = new Logger(LeaderboardComputeService.name);

  constructor(private readonly prisma: PrismaService) {}

  async recomputeAll(now = new Date()): Promise<{ entries: number; stats: number }> {
    let entries = 0;
    for (const { period, start } of periodsToBuild(now)) {
      entries += await this.buildBoards(period, start, now);
    }
    const stats = await this.buildStats(now);
    this.logger.log({ entries, stats }, "Leaderboards rebuilt");
    return { entries, stats };
  }

  /** All exams' boards for one period. */
  async buildBoards(period: LeaderboardPeriod, start: Date, now: Date): Promise<number> {
    const [, inserted] = await this.prisma.$transaction([
      this.prisma.$executeRaw`
        DELETE FROM leaderboard_entries
        WHERE period = ${period}::leaderboard_period AND period_start = ${start}`,
      this.prisma.$executeRaw`
        INSERT INTO leaderboard_entries
          (id, exam_id, period, period_start, user_id, score, rank, tests_taken, computed_at)
        SELECT gen_random_uuid(), s.exam_id, ${period}::leaderboard_period, ${start}, s.user_id,
               s.score,
               RANK() OVER (PARTITION BY s.exam_id ORDER BY s.score DESC, s.accuracy DESC NULLS LAST),
               s.tests, ${now}
        FROM (
          SELECT t.exam_id, a.user_id,
                 ROUND(SUM(GREATEST(a.score, 0) * 100 / NULLIF(a.max_score, 0)), 2) AS score,
                 COUNT(*)::int AS tests,
                 SUM(a.correct)::numeric / NULLIF(SUM(a.correct + a.wrong), 0) AS accuracy
          FROM test_attempts a
          JOIN tests t ON t.id = a.test_id
          JOIN users u ON u.id = a.user_id
          WHERE a.is_ranked AND a.status = 'submitted' AND a.max_score > 0
            AND a.submitted_at >= ${start}
            AND u.deleted_at IS NULL AND u.is_active
          GROUP BY t.exam_id, a.user_id
        ) s`,
    ]);
    return inserted;
  }

  /** Upserts user_stats for everyone with a submitted attempt. */
  async buildStats(now: Date): Promise<number> {
    const today = istToday(now);
    return this.prisma.$executeRaw`
      WITH sub AS (
        SELECT a.user_id, t.exam_id, a.test_id, a.is_ranked, a.score, a.max_score,
               a.correct, a.wrong, a.time_taken_sec, a.submitted_at
        FROM test_attempts a JOIN tests t ON t.id = a.test_id
        WHERE a.status = 'submitted'
      ),
      ranked AS (
        SELECT user_id, exam_id,
               RANK() OVER (PARTITION BY test_id ORDER BY score DESC, time_taken_sec ASC) AS r
        FROM sub WHERE is_ranked
      ),
      agg AS (
        SELECT user_id, exam_id,
               COUNT(DISTINCT test_id)::int AS tests,
               ROUND(AVG(GREATEST(score, 0) * 100 / NULLIF(max_score, 0)) FILTER (WHERE is_ranked), 2) AS avg_score,
               ROUND(100 * SUM(correct) FILTER (WHERE is_ranked)::numeric
                     / NULLIF(SUM(correct + wrong) FILTER (WHERE is_ranked), 0), 2) AS accuracy
        FROM sub GROUP BY user_id, exam_id
      ),
      best AS (SELECT user_id, exam_id, MIN(r)::int AS best_rank FROM ranked GROUP BY user_id, exam_id),
      days AS (
        SELECT DISTINCT user_id, exam_id, (submitted_at AT TIME ZONE 'Asia/Kolkata')::date AS d FROM sub
      ),
      islands AS (
        SELECT user_id, exam_id, d,
               d - (ROW_NUMBER() OVER (PARTITION BY user_id, exam_id ORDER BY d))::int AS grp
        FROM days
      ),
      streak AS (
        SELECT DISTINCT ON (user_id, exam_id) user_id, exam_id, MAX(d) AS last_day, COUNT(*)::int AS len
        FROM islands GROUP BY user_id, exam_id, grp
        ORDER BY user_id, exam_id, MAX(d) DESC
      )
      INSERT INTO user_stats
        (user_id, exam_id, tests_taken, avg_score, accuracy, best_rank, current_streak, last_active_on, computed_at)
      SELECT agg.user_id, agg.exam_id, agg.tests, agg.avg_score, agg.accuracy, best.best_rank,
             CASE WHEN streak.last_day >= ${today}::date - 1 THEN streak.len ELSE 0 END,
             streak.last_day, ${now}
      FROM agg
      LEFT JOIN best ON best.user_id = agg.user_id AND best.exam_id = agg.exam_id
      LEFT JOIN streak ON streak.user_id = agg.user_id AND streak.exam_id = agg.exam_id
      ON CONFLICT (user_id, exam_id) DO UPDATE SET
        tests_taken = EXCLUDED.tests_taken, avg_score = EXCLUDED.avg_score,
        accuracy = EXCLUDED.accuracy, best_rank = EXCLUDED.best_rank,
        current_streak = EXCLUDED.current_streak, last_active_on = EXCLUDED.last_active_on,
        computed_at = EXCLUDED.computed_at`;
  }
}

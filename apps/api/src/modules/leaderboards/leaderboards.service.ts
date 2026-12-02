import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import {
  LEADERBOARD_PERIODS,
  type LeaderboardDto,
  type LeaderboardPeriod,
  type LeaderboardRowDto,
  type MyRankDto,
  periodStart,
  type PublicProfileDto,
} from "@repo/types";
import { type Prisma } from "../../generated/prisma/client.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { STORAGE_ADAPTER, type StorageAdapter } from "../../storage/storage.types.js";

const num = (d: Prisma.Decimal | number | null | undefined) => (d == null ? null : Number(d));
const notFound = (what = "Profile") =>
  new NotFoundException({ code: "NOT_FOUND", message: `${what} not found` });

type ProfileFlags = {
  fullName: string;
  username: string;
  avatarKey: string | null;
  district: string | null;
  isPublic: boolean;
  showDistrict: boolean;
  showOnLeaderboard: boolean;
  hiddenAt: Date | null;
};

/**
 * Read side of leaderboards, stats and public profiles. Everything here goes
 * out to anonymous visitors, so each DTO is built field by field from a
 * whitelist (never spreading a DB row): no email, phone, public id, payments
 * or points.
 */
@Injectable()
export class LeaderboardsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_ADAPTER) private readonly storage: StorageAdapter,
  ) {}

  /** How a student appears on a board, honouring privacy and moderation. */
  row(
    e: { rank: number; score: Prisma.Decimal; testsTaken: number },
    p: ProfileFlags | null,
  ): LeaderboardRowDto {
    const anonymous = !p || !p.showOnLeaderboard || !!p.hiddenAt;
    return {
      rank: e.rank,
      anonymous,
      displayName: anonymous ? null : p.fullName,
      username: !anonymous && p.isPublic ? p.username : null,
      avatarUrl: !anonymous && p.avatarKey ? this.storage.getPublicUrl(p.avatarKey) : null,
      district: !anonymous && p.showDistrict ? p.district : null,
      score: Number(e.score),
      testsTaken: e.testsTaken,
    };
  }

  async board(
    examSlug: string,
    period: LeaderboardPeriod,
    page: number,
    pageSize: number,
  ): Promise<LeaderboardDto> {
    const exam = await this.prisma.exam.findFirst({ where: { slug: examSlug, isActive: true } });
    if (!exam) throw notFound("Exam");
    const start = periodStart(period);
    const where = { examId: exam.id, period, periodStart: start };
    const [total, entries] = await Promise.all([
      this.prisma.leaderboardEntry.count({ where }),
      this.prisma.leaderboardEntry.findMany({
        where,
        orderBy: [{ rank: "asc" }, { userId: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { user: { select: { profile: true } } },
      }),
    ]);
    return {
      exam: { slug: exam.slug, name: exam.name, nameHi: exam.nameHi },
      period,
      periodStart: start.toISOString(),
      computedAt: entries[0]?.computedAt.toISOString() ?? (await this.lastComputedAt()),
      total,
      page,
      pageSize,
      rows: entries.map((e) => this.row(e, e.user.profile)),
    };
  }

  private async lastComputedAt(): Promise<string | null> {
    const r = await this.prisma.leaderboardEntry.aggregate({ _max: { computedAt: true } });
    return r._max.computedAt?.toISOString() ?? null;
  }

  /** The student's own standing on each current board (dashboard widget). */
  async myRank(userId: string): Promise<MyRankDto> {
    const starts = Object.fromEntries(
      LEADERBOARD_PERIODS.map((p) => [p, periodStart(p)]),
    ) as Record<LeaderboardPeriod, Date>;
    const [targets, mine, stats] = await Promise.all([
      this.prisma.userTargetExam.findMany({ where: { userId }, include: { exam: true } }),
      this.prisma.leaderboardEntry.findMany({
        where: {
          userId,
          OR: LEADERBOARD_PERIODS.map((p) => ({ period: p, periodStart: starts[p] })),
        },
        include: { exam: true },
      }),
      this.prisma.userStat.findMany({ where: { userId } }),
    ]);
    const exams = new Map<string, { slug: string; name: string; nameHi: string }>();
    for (const t of targets) exams.set(t.exam.id, t.exam);
    for (const m of mine) exams.set(m.exam.id, m.exam);
    const totals = await this.totals([...exams.keys()], starts);
    return {
      computedAt: await this.lastComputedAt(),
      exams: [...exams.entries()].map(([examId, e]) => {
        const ranks: MyRankDto["exams"][number]["ranks"] = {};
        for (const m of mine.filter((x) => x.examId === examId))
          ranks[m.period] = {
            rank: m.rank,
            total: totals.get(`${examId}:${m.period}`) ?? 0,
            score: Number(m.score),
          };
        return {
          slug: e.slug,
          name: e.name,
          nameHi: e.nameHi,
          ranks,
          currentStreak: stats.find((s) => s.examId === examId)?.currentStreak ?? 0,
        };
      }),
    };
  }

  private async totals(examIds: string[], starts: Record<LeaderboardPeriod, Date>) {
    if (!examIds.length) return new Map<string, number>();
    const grouped = await this.prisma.leaderboardEntry.groupBy({
      by: ["examId", "period"],
      where: {
        examId: { in: examIds },
        OR: LEADERBOARD_PERIODS.map((p) => ({ period: p, periodStart: starts[p] })),
      },
      _count: true,
    });
    return new Map(grouped.map((g) => [`${g.examId}:${g.period}`, g._count]));
  }

  async publicProfile(rawUsername: string): Promise<PublicProfileDto> {
    const username = rawUsername.trim().toLowerCase();
    const p = await this.prisma.userProfile.findUnique({
      where: { username },
      include: {
        user: {
          select: {
            id: true,
            isActive: true,
            deletedAt: true,
            createdAt: true,
            targetExams: { include: { exam: true } },
          },
        },
      },
    });
    if (!p || !p.user.isActive || p.user.deletedAt || p.hiddenAt) throw notFound();

    const empty: PublicProfileDto = {
      username: p.username,
      isPrivate: true,
      fullName: null,
      avatarUrl: null,
      bio: null,
      qualification: null,
      district: null,
      memberSince: null,
      targetExams: [],
      exams: null,
      recentTests: null,
    };
    if (!p.isPublic) return empty;

    const base: PublicProfileDto = {
      ...empty,
      isPrivate: false,
      fullName: p.fullName,
      avatarUrl: p.avatarKey ? this.storage.getPublicUrl(p.avatarKey) : null,
      bio: p.bio,
      qualification: p.qualification,
      district: p.showDistrict ? p.district : null,
      memberSince: p.user.createdAt.toISOString(),
      targetExams: p.user.targetExams.map((t) => ({
        slug: t.exam.slug,
        name: t.exam.name,
        nameHi: t.exam.nameHi,
      })),
    };
    if (!p.showScores) return base;

    const userId = p.user.id;
    const starts = Object.fromEntries(
      LEADERBOARD_PERIODS.map((x) => [x, periodStart(x)]),
    ) as Record<LeaderboardPeriod, Date>;
    const [stats, entries] = await Promise.all([
      this.prisma.userStat.findMany({ where: { userId }, include: { exam: true } }),
      // Ranks only when they also appear by name on the boards.
      p.showOnLeaderboard
        ? this.prisma.leaderboardEntry.findMany({
            where: {
              userId,
              OR: LEADERBOARD_PERIODS.map((x) => ({ period: x, periodStart: starts[x] })),
            },
          })
        : Promise.resolve([]),
    ]);
    const totals = await this.totals(
      stats.map((s) => s.examId),
      starts,
    );
    return {
      ...base,
      exams: stats
        .filter((s) => s.exam.isActive)
        .map((s) => {
          const ranks: NonNullable<PublicProfileDto["exams"]>[number]["ranks"] = {};
          for (const e of entries.filter((x) => x.examId === s.examId))
            ranks[e.period] = { rank: e.rank, total: totals.get(`${s.examId}:${e.period}`) ?? 0 };
          return {
            slug: s.exam.slug,
            name: s.exam.name,
            nameHi: s.exam.nameHi,
            testsTaken: s.testsTaken,
            avgScore: num(s.avgScore),
            accuracy: num(s.accuracy),
            bestRank: s.bestRank,
            currentStreak: s.currentStreak,
            ranks,
          };
        }),
      recentTests: await this.recentTests(userId),
    };
  }

  private async recentTests(userId: string): Promise<NonNullable<PublicProfileDto["recentTests"]>> {
    const rows = await this.prisma.$queryRaw<
      {
        title: string;
        slug: string;
        score: Prisma.Decimal;
        max_score: Prisma.Decimal;
        submitted_at: Date;
        rank: bigint;
        total: bigint;
      }[]
    >`
      SELECT t.title, e.slug, a.score, a.max_score, a.submitted_at,
             (SELECT COUNT(*) + 1 FROM test_attempts b
               WHERE b.test_id = a.test_id AND b.is_ranked AND b.status = 'submitted'
                 AND (b.score > a.score OR (b.score = a.score AND b.time_taken_sec < a.time_taken_sec))) AS rank,
             (SELECT COUNT(*) FROM test_attempts b
               WHERE b.test_id = a.test_id AND b.is_ranked AND b.status = 'submitted') AS total
      FROM test_attempts a
      JOIN tests t ON t.id = a.test_id
      JOIN exams e ON e.id = t.exam_id
      WHERE a.user_id = ${userId}::uuid AND a.is_ranked AND a.status = 'submitted' AND a.max_score > 0
      ORDER BY a.submitted_at DESC
      LIMIT 10`;
    return rows.map((r) => ({
      title: r.title,
      examSlug: r.slug,
      percent: Math.round(Math.max(0, Number(r.score) / Number(r.max_score)) * 1000) / 10,
      rank: Number(r.rank),
      total: Number(r.total),
      submittedAt: r.submitted_at.toISOString(),
    }));
  }
}

import { LEADERBOARD_PERIODS, type LeaderboardPeriod } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import { cn } from "@repo/ui/lib/utils";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { UserAvatar } from "@/components/dashboard/user-avatar";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";
import { localName } from "@/lib/content";
import { pageMetadata } from "@/lib/metadata";
import { getLeaderboard } from "@/lib/public-api";

type Props = {
  params: Promise<{ locale: "en" | "hi"; examSlug: string }>;
  searchParams: Promise<{ period?: string; page?: string }>;
};

const asPeriod = (p?: string): LeaderboardPeriod =>
  (LEADERBOARD_PERIODS as readonly string[]).includes(p ?? "")
    ? (p as LeaderboardPeriod)
    : "weekly";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, examSlug } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  const board = await getLeaderboard(examSlug, "weekly", 1).catch(() => null);
  if (!board) return { title: t("leaderboard") };
  // Indexable; the canonical URL is the weekly board.
  return pageMetadata(
    locale,
    `/leaderboard/${examSlug}`,
    t("leaderboardExam", { exam: localName(board.exam, locale) }),
  );
}

export default async function LeaderboardPage({ params, searchParams }: Props) {
  const { locale, examSlug } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const period = asPeriod(sp.period);
  const page = Math.max(1, Math.min(100, Number(sp.page) || 1));
  const board = await getLeaderboard(examSlug, period, page);
  if (!board) notFound();
  const t = await getTranslations("Leaderboard");
  const format = await getFormatter();
  const totalPages = Math.max(1, Math.ceil(board.total / board.pageSize));
  const href = (p: LeaderboardPeriod, pg = 1) =>
    `/leaderboard/${examSlug}?period=${p}${pg > 1 ? `&page=${pg}` : ""}`;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid max-w-3xl gap-6 px-4 py-12">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">
            {t("examTitle", { exam: localName(board.exam, locale) })}
          </h1>
          <p className="text-sm text-muted-foreground">{t("howScored")}</p>
        </div>
        <nav className="flex gap-2" aria-label={t("title")}>
          {LEADERBOARD_PERIODS.map((p) => (
            <Button key={p} size="sm" variant={p === period ? "default" : "outline"} asChild>
              <Link href={href(p)} aria-current={p === period ? "page" : undefined}>
                {t(p)}
              </Link>
            </Button>
          ))}
        </nav>
        {board.rows.length === 0 ? (
          <div className="rounded-md border p-8 text-center text-muted-foreground">
            <p>{t("empty")}</p>
            <Button className="mt-4" asChild>
              <Link href="/tests">{t("takeTest")}</Link>
            </Button>
          </div>
        ) : (
          <ol className="divide-y rounded-md border" aria-label={t(period)}>
            {board.rows.map((r, i) => (
              <li key={`${r.rank}-${i}`} className="flex items-center gap-3 p-3">
                <span
                  className={cn(
                    "w-10 shrink-0 text-center font-semibold tabular-nums",
                    r.rank <= 3 && "text-amber-700",
                  )}
                >
                  #{r.rank}
                </span>
                <UserAvatar name={r.displayName ?? "?"} url={r.avatarUrl} className="size-8" />
                <div className="min-w-0 flex-1">
                  {r.username ? (
                    <Link href={`/u/${r.username}`} className="font-medium hover:underline">
                      {r.displayName}
                    </Link>
                  ) : (
                    <span className={cn("font-medium", r.anonymous && "text-muted-foreground")}>
                      {r.displayName ?? t("anonymous")}
                    </span>
                  )}
                  {r.district ? (
                    <p className="text-xs capitalize text-muted-foreground">
                      {r.district.replace(/-/g, " ")}
                    </p>
                  ) : null}
                </div>
                <div className="text-right">
                  <p className="font-semibold tabular-nums">{format.number(r.score)}</p>
                  <p className="text-xs text-muted-foreground">
                    {r.testsTaken} {t("tests")}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {board.computedAt
              ? t("updated", { time: format.relativeTime(new Date(board.computedAt)) })
              : null}
          </span>
          {totalPages > 1 ? (
            <span className="flex gap-2">
              {page > 1 ? (
                <Button size="sm" variant="outline" asChild>
                  <Link href={href(period, page - 1)}>{t("prev")}</Link>
                </Button>
              ) : null}
              {page < totalPages ? (
                <Button size="sm" variant="outline" asChild>
                  <Link href={href(period, page + 1)}>{t("next")}</Link>
                </Button>
              ) : null}
            </span>
          ) : null}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

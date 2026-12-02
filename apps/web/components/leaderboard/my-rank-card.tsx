"use client";

import type { MyRankDto } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { useQuery } from "@tanstack/react-query";
import { Flame, Trophy } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMe } from "@/hooks/use-me";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import { localName } from "@/lib/content";

const PERIODS = ["weekly", "monthly", "all_time"] as const;

/** Dashboard widget: the student's place on each board for their exams. */
export function MyRankCard() {
  const t = useTranslations("MyRank");
  const tl = useTranslations("Leaderboard");
  const locale = useLocale();
  const { data: me } = useMe();
  const q = useQuery({ queryKey: ["my-rank"], queryFn: () => api<MyRankDto>("/me/rank") });
  const exams = q.data?.exams ?? [];
  const anyRank = exams.some((e) => Object.keys(e.ranks).length > 0);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <Trophy className="size-5 text-amber-500" /> {t("title")}
        </CardTitle>
        {me?.profile.isPublic ? (
          <Button variant="ghost" size="sm" asChild>
            <Link href={`/u/${me.profile.username}`}>{t("viewProfile")}</Link>
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="grid gap-3">
        {q.data && !anyRank ? <p className="text-sm text-muted-foreground">{t("none")}</p> : null}
        {exams.map((e) => (
          <div
            key={e.slug}
            className="grid gap-2 rounded-md border p-3"
            data-testid={`my-rank-${e.slug}`}
          >
            <div className="flex items-center justify-between gap-2">
              <Link href={`/leaderboard/${e.slug}`} className="font-medium hover:underline">
                {localName(e, locale)}
              </Link>
              <span className="flex items-center gap-1 text-sm text-muted-foreground">
                <Flame className="size-4 text-orange-500" />
                {t("streak", { count: e.currentStreak })}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-sm">
              {PERIODS.map((p) => (
                <div key={p}>
                  <p className="font-semibold">
                    {e.ranks[p]
                      ? t("rankOf", { rank: e.ranks[p].rank, total: e.ranks[p].total })
                      : t("notRanked")}
                  </p>
                  <p className="text-xs text-muted-foreground">{tl(p)}</p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

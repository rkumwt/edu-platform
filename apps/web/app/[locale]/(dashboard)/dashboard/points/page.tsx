"use client";

import { formatInr, type PointTransactionDto } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Coins } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { usePoints } from "@/components/rewards/use-points";
import { Link } from "@/i18n/navigation";
import { apiPage } from "@/lib/api/client";

export default function PointsPage() {
  const t = useTranslations("Points");
  const format = useFormatter();
  const summary = usePoints();
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: ["my-points-history", page],
    queryFn: () => apiPage<PointTransactionDto>(`/me/points/history?page=${page}`),
    placeholderData: keepPreviousData,
  });
  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium" });
  const s = summary.data;
  const meta = history.data?.meta;

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardDescription>{t("balance")}</CardDescription>
            <CardTitle className="flex items-center gap-2 text-3xl" data-testid="points-balance">
              <Coins className="size-7 text-amber-500" /> {s?.balance ?? "—"}
            </CardTitle>
            {s ? (
              <CardDescription>
                {t("worth", { amount: formatInr(s.balance * s.pointValuePaise) })}.{" "}
                {t("use", { percent: s.maxRedeemPercent })}
              </CardDescription>
            ) : null}
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>{t("expiring")}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-1 text-sm">
            {s && s.expiringSoon.length === 0 ? (
              <p className="text-muted-foreground">{t("noneExpiring")}</p>
            ) : null}
            {s?.expiringSoon.map((e) => (
              <p key={e.expiresAt} className="font-medium text-amber-700 dark:text-amber-400">
                {t("expiringItem", { points: e.points, date: date(e.expiresAt) })}
              </p>
            ))}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>{t("history")}</CardTitle>
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/refer">{t("refer")}</Link>
          </Button>
        </CardHeader>
        <CardContent className="grid gap-2">
          {history.data && history.data.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("none")}</p>
          ) : null}
          {history.data?.data.map((tx) => (
            <div
              key={tx.id}
              className="flex items-center justify-between gap-3 rounded-md border p-3 text-sm"
            >
              <div>
                <p className="font-medium">
                  {t(`type_${tx.type}`)} · {t(`source_${tx.source}`)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {date(tx.createdAt)}
                  {tx.note ? ` · ${tx.note}` : ""}
                  {tx.points > 0 && tx.expiresAt
                    ? ` · ${t("expires", { date: date(tx.expiresAt) })}`
                    : ""}
                </p>
              </div>
              <span
                className={
                  tx.points > 0
                    ? "font-semibold text-green-700 dark:text-green-400"
                    : "font-semibold"
                }
              >
                {tx.points > 0 ? `+${tx.points}` : tx.points}
              </span>
            </div>
          ))}
          {meta && meta.totalPages > 1 ? (
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                {t("prev")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= meta.totalPages}
                onClick={() => setPage(page + 1)}
              >
                {t("next")}
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

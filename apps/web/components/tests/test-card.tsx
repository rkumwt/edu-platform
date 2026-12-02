"use client";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Lock } from "lucide-react";
import { useFormatter, useLocale, useNow, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { localName, type TestListItem } from "@/lib/content";

export function TestCard({ test }: { test: TestListItem }) {
  const t = useTranslations();
  const locale = useLocale();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 }).getTime();
  const notOpen = test.availableFrom && new Date(test.availableFrom).getTime() > now;
  const closed = test.availableUntil && new Date(test.availableUntil).getTime() < now;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {test.title}
          {test.locked ? (
            <Badge variant="secondary">
              <Lock className="size-3" /> {t("Exam.premium")}
            </Badge>
          ) : test.isFree ? (
            <Badge variant="outline">{t("Exam.free")}</Badge>
          ) : null}
        </CardTitle>
        <CardDescription>
          {localName(test.exam, locale)} · {t("Tests.questions", { count: test.questionCount })} ·{" "}
          {t("Tests.minutes", { count: test.durationMin })} ·{" "}
          {t("Tests.marking", { plus: test.marksPerQuestion, minus: test.negativeMarks })}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-2">
        {test.my?.inProgressAttemptId ? (
          <Button asChild>
            <Link href={`/attempts/${test.my.inProgressAttemptId}`}>{t("Tests.resume")}</Link>
          </Button>
        ) : notOpen ? (
          <Badge variant="outline">
            {t("Tests.notOpenYet", {
              date: format.dateTime(new Date(test.availableFrom!), {
                dateStyle: "medium",
                timeStyle: "short",
              }),
            })}
          </Badge>
        ) : closed ? (
          <Badge variant="outline">{t("Tests.closed")}</Badge>
        ) : (
          <Button asChild variant={test.my?.attempts ? "outline" : "default"}>
            <Link href={`/tests/${test.id}`}>
              {test.my?.attempts ? t("Tests.retake") : t("Tests.start")}
            </Link>
          </Button>
        )}
        {test.my?.lastSubmittedAttemptId ? (
          <Button asChild variant="ghost">
            <Link href={`/results/${test.my.lastSubmittedAttemptId}`}>{t("Tests.viewResult")}</Link>
          </Button>
        ) : null}
        {test.my?.bestScore !== null && test.my?.bestScore !== undefined ? (
          <span className="text-sm text-muted-foreground">
            {t("Tests.bestScore", { score: test.my.bestScore })}
          </span>
        ) : null}
      </CardContent>
    </Card>
  );
}

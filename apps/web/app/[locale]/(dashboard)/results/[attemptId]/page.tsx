"use client";

import type { AttemptResultDto } from "@repo/types";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { cn } from "@repo/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, MinusCircle, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { useState } from "react";
import { FormAlert } from "@/components/auth/form-alert";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import { useErrorMessage } from "@/lib/use-error-message";

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

export default function ResultPage() {
  const t = useTranslations("Result");
  const { attemptId } = useParams<{ attemptId: string }>();
  const toMessage = useErrorMessage();
  const [filter, setFilter] = useState<"all" | "wrong" | "unanswered">("all");
  const result = useQuery({
    queryKey: ["result", attemptId],
    queryFn: () => api<AttemptResultDto>(`/attempts/${attemptId}/result`),
  });

  if (result.isError) return <FormAlert message={toMessage(result.error)} />;
  const r = result.data;
  if (!r) return null;
  const shown = r.questions.filter((q) =>
    filter === "wrong" ? q.chosen && !q.isCorrect : filter === "unanswered" ? !q.chosen : true,
  );

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{r.testTitle}</h1>
        <p className="text-muted-foreground">{t("title")}</p>
      </div>
      {r.autoSubmitted ? <FormAlert tone="success" message={t("autoSubmitted")} /> : null}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardDescription>{t("score")}</CardDescription>
            <CardTitle className="text-3xl" data-testid="score">
              {r.score}
            </CardTitle>
            <CardDescription>{t("outOf", { max: r.maxScore })}</CardDescription>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>{t("rank")}</CardDescription>
            {r.rank ? (
              <>
                <CardTitle className="text-3xl">
                  {t("rankOf", { rank: r.rank.rank, total: r.rank.total })}
                </CardTitle>
                <CardDescription>
                  {t("percentile", { percentile: r.rank.percentile })}
                </CardDescription>
              </>
            ) : (
              <CardDescription>{t("practiceNote")}</CardDescription>
            )}
          </CardHeader>
        </Card>
        <Card>
          <CardContent className="grid gap-1 pt-6 text-sm">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-emerald-600" /> {t("correct")}:{" "}
              <b>{r.correct}</b>
            </span>
            <span className="flex items-center gap-2">
              <XCircle className="size-4 text-destructive" /> {t("wrong")}: <b>{r.wrong}</b>
            </span>
            <span className="flex items-center gap-2">
              <MinusCircle className="size-4 text-muted-foreground" /> {t("unanswered")}:{" "}
              <b>{r.unanswered}</b>
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>{t("time")}</CardDescription>
            <CardTitle className="text-3xl">{mmss(r.timeTakenSec)}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-medium">{t("solutions")}</h2>
          <div className="flex gap-1">
            {(["all", "wrong", "unanswered"] as const).map((f) => (
              <Button
                key={f}
                size="sm"
                variant={filter === f ? "secondary" : "ghost"}
                onClick={() => setFilter(f)}
              >
                {t(f === "all" ? "filterAll" : f === "wrong" ? "filterWrong" : "filterUnanswered")}
              </Button>
            ))}
          </div>
        </div>
        {shown.map((q) => (
          <Card key={q.id}>
            <CardHeader>
              <CardTitle className="flex items-start gap-2 text-base font-medium" lang={q.language}>
                <span className="text-muted-foreground">{q.position}.</span>
                <span className="whitespace-pre-wrap">{q.text}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              {q.options.map((o) => (
                <div
                  key={o.key}
                  className={cn(
                    "flex items-start gap-2 rounded-md border p-2 text-sm",
                    o.key === q.correctOption &&
                      "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30",
                    o.key === q.chosen && !q.isCorrect && "border-destructive bg-destructive/5",
                  )}
                  lang={q.language}
                >
                  <span className="font-mono">{o.key}.</span> {o.text}
                  {o.key === q.correctOption ? (
                    <Badge className="ml-auto">{t("correctAnswer")}</Badge>
                  ) : o.key === q.chosen ? (
                    <Badge variant="destructive" className="ml-auto">
                      {t("yourAnswer")}
                    </Badge>
                  ) : null}
                </div>
              ))}
              {!q.chosen ? (
                <p className="text-sm text-muted-foreground">{t("notAnswered")}</p>
              ) : null}
              {q.explanation ? (
                <p className="rounded-md bg-muted p-3 text-sm" lang={q.language}>
                  <b>{t("explanation")}:</b> {q.explanation}
                </p>
              ) : null}
            </CardContent>
          </Card>
        ))}
      </section>
      <Button variant="outline" className="justify-self-start" asChild>
        <Link href="/tests">{t("backToTests")}</Link>
      </Button>
    </div>
  );
}

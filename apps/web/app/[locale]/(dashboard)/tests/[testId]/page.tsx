"use client";

import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import type { AttemptDto } from "@repo/types";
import { FormAlert } from "@/components/auth/form-alert";
import { Link, useRouter } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import type { TestListItem } from "@/lib/content";
import { useErrorMessage } from "@/lib/use-error-message";

export default function TestIntroPage() {
  const t = useTranslations("Tests");
  const tExam = useTranslations("Exam");
  const { testId } = useParams<{ testId: string }>();
  const router = useRouter();
  const toMessage = useErrorMessage();
  const test = useQuery({
    queryKey: ["test", testId],
    queryFn: () => api<TestListItem>(`/tests/${testId}`),
  });
  const start = useMutation({
    mutationFn: () => api<AttemptDto>(`/tests/${testId}/attempts`, { method: "POST" }),
    onSuccess: (a) => router.push(`/attempts/${a.id}`),
  });

  if (test.isError) return <FormAlert message={toMessage(test.error)} />;
  if (!test.data) return null;
  const x = test.data;
  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle className="text-xl">
          <h1>{x.title}</h1>
        </CardTitle>
        <CardDescription>
          {t("questions", { count: x.questionCount })} · {t("minutes", { count: x.durationMin })} ·{" "}
          {t("marking", { plus: x.marksPerQuestion, minus: x.negativeMarks })}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {x.description ? <p className="text-sm">{x.description}</p> : null}
        <div>
          <h2 className="mb-2 font-medium">{t("instructionsTitle")}</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>{t("instructions1")}</li>
            <li>{t("instructions2")}</li>
            <li>{t("instructions3", { minus: x.negativeMarks })}</li>
            <li>{t("instructions4")}</li>
          </ul>
        </div>
        <FormAlert
          message={
            start.isError
              ? toMessage(start.error)
              : x.locked
                ? toMessage("SUBSCRIPTION_REQUIRED")
                : null
          }
        />
        {x.locked ? (
          <Button variant="outline" className="justify-self-start" asChild>
            <Link href="/pricing">{tExam("seePlans")}</Link>
          </Button>
        ) : null}
        <Button
          size="lg"
          className="justify-self-start"
          disabled={x.locked || start.isPending}
          onClick={() => start.mutate()}
        >
          {x.my?.inProgressAttemptId ? t("resume") : x.my?.attempts ? t("retake") : t("start")}
        </Button>
      </CardContent>
    </Card>
  );
}

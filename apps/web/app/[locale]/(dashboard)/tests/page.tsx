"use client";

import { Badge } from "@repo/ui/components/badge";
import { Skeleton } from "@repo/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import { TestCard } from "@/components/tests/test-card";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import type { MyAttempt, TestListItem } from "@/lib/content";

export default function TestsPage() {
  const t = useTranslations("Tests");
  const format = useFormatter();
  const tests = useQuery({
    queryKey: ["my-tests"],
    queryFn: () => api<TestListItem[]>("/me/tests"),
  });
  const attempts = useQuery({
    queryKey: ["my-attempts"],
    queryFn: () => api<MyAttempt[]>("/me/attempts"),
  });

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>
      <section className="grid gap-4">
        <h2 className="text-lg font-medium">{t("myTests")}</h2>
        {tests.isPending ? <Skeleton className="h-28" /> : null}
        <div className="grid gap-4 lg:grid-cols-2">
          {(tests.data ?? []).map((test) => (
            <TestCard key={test.id} test={test} />
          ))}
        </div>
      </section>
      <section className="grid gap-3">
        <h2 className="text-lg font-medium">{t("recent")}</h2>
        {attempts.data?.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noRecent")}</p>
        ) : null}
        <ul className="divide-y rounded-md border">
          {(attempts.data ?? []).slice(0, 10).map((a) => (
            <li key={a.id}>
              <Link
                href={a.status === "submitted" ? `/results/${a.id}` : `/attempts/${a.id}`}
                className="flex items-center justify-between gap-3 p-3 text-sm hover:bg-muted"
              >
                <span>
                  <span className="font-medium">{a.testTitle}</span>{" "}
                  <Badge variant="outline">{a.isRanked ? t("ranked") : t("practice")}</Badge>
                  <span className="block text-xs text-muted-foreground">
                    {format.dateTime(new Date(a.startedAt), {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                </span>
                {a.status === "submitted" ? (
                  <span className="font-medium">
                    {a.score} / {a.maxScore}
                  </span>
                ) : (
                  <Badge>{t("inProgress")}</Badge>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

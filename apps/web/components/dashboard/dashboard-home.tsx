"use client";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { toast } from "@repo/ui/components/sonner";
import { MyRankCard } from "@/components/leaderboard/my-rank-card";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { useMe } from "@/hooks/use-me";
import { Link } from "@/i18n/navigation";
import { CompletionCard } from "./completion-card";
import { VerifyBanner } from "./verify-banner";

export function DashboardHome({ welcome }: { welcome: boolean }) {
  const t = useTranslations("Dashboard");
  const locale = useLocale();
  const { data: me } = useMe();
  const shown = useRef(false);

  useEffect(() => {
    if (welcome && !shown.current) {
      shown.current = true;
      toast.success(t("welcome"));
    }
  }, [welcome, t]);

  if (!me) return null;
  const firstName = me.profile.fullName.split(/\s+/)[0] ?? me.profile.fullName;

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("greeting", { name: firstName })}
        </h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>
      <VerifyBanner />
      <InstallPrompt />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>{t("myExams")}</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/settings#exams">{t("editExams")}</Link>
            </Button>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {me.targetExams.map((exam) => (
              <Badge key={exam.id} variant="secondary">
                {locale === "hi" ? exam.nameHi : exam.name}
              </Badge>
            ))}
          </CardContent>
        </Card>
        <CompletionCard />
      </div>
      <MyRankCard />
    </div>
  );
}

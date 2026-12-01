"use client";

import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Progress } from "@repo/ui/components/progress";
import { useTranslations } from "next-intl";
import { useMe } from "@/hooks/use-me";
import { Link } from "@/i18n/navigation";

export function CompletionCard() {
  const t = useTranslations("Dashboard");
  const { data: me } = useMe();
  if (!me || me.profileCompletion >= 100) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("completionTitle", { percent: me.profileCompletion })}</CardTitle>
        <CardDescription>{t("completionHint")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <Progress
          value={me.profileCompletion}
          aria-label={t("completionTitle", { percent: me.profileCompletion })}
        />
        <Button variant="outline" size="sm" className="justify-self-start" asChild>
          <Link href="/profile">{t("completeProfile")}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

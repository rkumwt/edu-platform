import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Lock } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

/** Shown in place of premium content (or when sign-in is needed). */
export async function LockedCard({ needsLogin, next }: { needsLogin: boolean; next: string }) {
  const t = await getTranslations();
  return (
    <Card className="mx-auto max-w-lg text-center">
      <CardHeader>
        <Lock className="mx-auto size-8 text-muted-foreground" />
        <CardTitle>{needsLogin ? t("Exam.loginToOpen") : t("Exam.premiumTitle")}</CardTitle>
        {!needsLogin ? <CardDescription>{t("Exam.premiumBody")}</CardDescription> : null}
      </CardHeader>
      <CardContent>
        {needsLogin ? (
          <Button asChild>
            <Link href={{ pathname: "/login", query: { next } }}>{t("Nav.login")}</Link>
          </Button>
        ) : (
          <Button asChild>
            <Link href="/pricing">{t("Exam.seePlans")}</Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

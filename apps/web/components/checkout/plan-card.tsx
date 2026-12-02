import { formatInr, type PlanDto } from "@repo/types";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Check } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { localName } from "@/lib/content";

export async function PlanCard({ plan, locale }: { plan: PlanDto; locale: string }) {
  const t = await getTranslations("Pricing");
  return (
    <Card className="flex flex-col">
      <CardHeader>
        <Badge variant="outline" className="w-fit">
          {plan.exam ? localName(plan.exam, locale) : t("allExams")}
        </Badge>
        <CardTitle className="text-xl">
          <h2>{localName(plan, locale)}</h2>
        </CardTitle>
        {plan.description ? <CardDescription>{plan.description}</CardDescription> : null}
      </CardHeader>
      <CardContent className="grid flex-1 content-start gap-4">
        <p>
          <span className="text-3xl font-bold">{formatInr(plan.pricePaise)}</span>{" "}
          <span className="text-sm text-muted-foreground">
            {t("perPlan")} · {t("days", { count: plan.durationDays })}
          </span>
        </p>
        <ul className="grid gap-2 text-sm">
          {plan.features.map((f) => (
            <li key={f} className="flex items-start gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" /> {f}
            </li>
          ))}
        </ul>
      </CardContent>
      <CardFooter className="gap-2">
        <Button asChild className="flex-1">
          <Link href={`/checkout/${plan.id}`}>{t("choose")}</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link href={`/plans/${plan.slug}`}>{t("details")}</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

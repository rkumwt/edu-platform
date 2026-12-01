import type { ExamSummary } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";
import { getExams } from "@/lib/api/server";
import { pageMetadata } from "@/lib/metadata";

// Static, re-generated at most every 5 minutes (exam list from the API).
export const revalidate = 300;

type Props = { params: Promise<{ locale: "en" | "hi" }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return pageMetadata(locale, "/", t("home"));
}

export default async function HomePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Home");
  // The full marketing site comes in Phase 9. Don't fail the build if the API is down.
  const exams: ExamSummary[] = await getExams().catch(() => []);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex max-w-5xl flex-col gap-12 px-4 py-16">
        <section className="max-w-2xl space-y-4">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{t("title")}</h1>
          <p className="text-lg text-muted-foreground">{t("subtitle")}</p>
          <Button size="lg" asChild>
            <Link href="/register">{t("cta")}</Link>
          </Button>
        </section>
        <Card>
          <CardHeader>
            <CardTitle>{t("examsTitle")}</CardTitle>
            <CardDescription>{t("examsMore")}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 sm:grid-cols-3">
              {exams.map((exam) => (
                <li key={exam.id} className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-primary" />
                  {locale === "hi" ? exam.nameHi : exam.name}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </main>
    </>
  );
}

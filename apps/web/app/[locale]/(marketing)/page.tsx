import type { ExamSummary } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import { BookOpen, Languages, Timer, Trophy } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FaqList } from "@/components/faq-list";
import { faqLd, JsonLd, organizationLd, websiteLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";
import { getExams } from "@/lib/api/server";
import { localName } from "@/lib/content";
import { pageMetadata } from "@/lib/metadata";

// Static, re-generated at most every 5 minutes (exam list from the API).
export const revalidate = 300;

type Props = { params: Promise<{ locale: "en" | "hi" }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return pageMetadata(locale, "/", t("home"), { description: t("homeDesc") });
}

const FEATURES = [
  ["f1", Timer],
  ["f2", Languages],
  ["f3", Trophy],
  ["f4", BookOpen],
] as const;

export default async function HomePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Home");
  // Don't fail the build if the API is down.
  const exams: ExamSummary[] = await getExams().catch(() => []);
  const faqs = ([1, 2, 3, 4] as const).map((i) => ({ q: t(`q${i}`), a: t(`a${i}`) }));

  return (
    <>
      <JsonLd data={[organizationLd(), websiteLd(locale), faqLd(faqs)]} />
      <SiteHeader />
      <main className="mx-auto flex max-w-5xl flex-col gap-16 px-4 py-16">
        <section className="max-w-2xl space-y-5">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{t("title")}</h1>
          <p className="text-lg text-muted-foreground">{t("subtitle")}</p>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" asChild>
              <Link href="/register">{t("cta")}</Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/exams">{t("ctaSecondary")}</Link>
            </Button>
          </div>
        </section>

        <section aria-labelledby="exams" className="grid gap-4">
          <h2 id="exams" className="text-2xl font-semibold tracking-tight">
            {t("examsTitle")}
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {exams.map((exam) => (
              <Link key={exam.id} href={`/exams/${exam.slug}`} className="group">
                <Card className="h-full transition-colors group-hover:bg-muted/50">
                  <CardHeader>
                    <CardTitle className="text-base">{localName(exam, locale)}</CardTitle>
                    <CardDescription>{t("examCta")} →</CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            ))}
          </div>
        </section>

        <section aria-labelledby="features" className="grid gap-6">
          <h2 id="features" className="text-2xl font-semibold tracking-tight">
            {t("featuresTitle")}
          </h2>
          <div className="grid gap-6 sm:grid-cols-2">
            {FEATURES.map(([key, Icon]) => (
              <div key={key} className="flex gap-4">
                <Icon className="mt-1 size-6 shrink-0 text-primary" aria-hidden />
                <div>
                  <h3 className="font-medium">{t(`${key}Title`)}</h3>
                  <p className="text-sm text-muted-foreground">{t(`${key}Body`)}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="how" className="grid gap-4">
          <h2 id="how" className="text-2xl font-semibold tracking-tight">
            {t("howTitle")}
          </h2>
          <ol className="grid gap-4 sm:grid-cols-3">
            {(["h1", "h2", "h3"] as const).map((k, i) => (
              <li key={k} className="rounded-lg border p-4">
                <span className="mb-2 flex size-8 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                  {i + 1}
                </span>
                <p className="text-sm">{t(k)}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="faq" className="grid gap-4">
          <h2 id="faq" className="text-2xl font-semibold tracking-tight">
            {t("faqTitle")}
          </h2>
          <FaqList items={faqs} />
        </section>

        <section className="rounded-xl bg-primary px-6 py-10 text-center text-primary-foreground">
          <h2 className="text-2xl font-semibold">{t("finalTitle")}</h2>
          <p className="mt-2 opacity-80">{t("finalBody")}</p>
          <Button size="lg" variant="secondary" className="mt-6" asChild>
            <Link href="/register">{t("cta")}</Link>
          </Button>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

import { Card, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { breadcrumbLd, JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";
import { getExams } from "@/lib/api/server";
import { localName } from "@/lib/content";
import { absoluteUrl, pageMetadata } from "@/lib/metadata";

export const revalidate = 300;
type Props = { params: Promise<{ locale: "en" | "hi" }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return pageMetadata(locale, "/exams", t("exams"), { description: t("examsDesc") });
}

export default async function ExamsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("ExamsList");
  const tn = await getTranslations("Nav");
  const exams = await getExams().catch(() => []);
  return (
    <>
      <JsonLd
        data={[
          breadcrumbLd([
            [tn("home"), absoluteUrl(locale, "/")],
            [t("title"), absoluteUrl(locale, "/exams")],
          ]),
          {
            "@context": "https://schema.org",
            "@type": "ItemList",
            itemListElement: exams.map((e, i) => ({
              "@type": "ListItem",
              position: i + 1,
              url: absoluteUrl(locale, `/exams/${e.slug}`),
              name: localName(e, locale),
            })),
          },
        ]}
      />
      <SiteHeader />
      <main className="mx-auto grid max-w-5xl gap-8 px-4 py-12">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
          <p className="text-muted-foreground">{t("subtitle")}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {exams.map((e) => (
            <Link key={e.slug} href={`/exams/${e.slug}`} className="group">
              <Card className="h-full transition-colors group-hover:bg-muted/50">
                <CardHeader>
                  <CardTitle>
                    <h2>{localName(e, locale)}</h2>
                  </CardTitle>
                  <CardDescription>
                    {(locale === "hi" ? e.summaryHi : e.summary) ?? ""}
                  </CardDescription>
                  <span className="text-sm font-medium text-primary">{t("view")} →</span>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

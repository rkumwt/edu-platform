import { Card, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import { Trophy } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";
import { getExams } from "@/lib/api/server";
import { localName } from "@/lib/content";
import { pageMetadata } from "@/lib/metadata";

export const revalidate = 300;
type Props = { params: Promise<{ locale: "en" | "hi" }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return pageMetadata(locale, "/leaderboard", t("leaderboard"), {
    description: t("leaderboardDesc"),
  });
}

export default async function LeaderboardsIndex({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Leaderboard");
  const exams = await getExams().catch(() => []);
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid max-w-3xl gap-6 px-4 py-12">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="text-muted-foreground">{t("subtitle")}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {exams.map((e) => (
            <Link key={e.slug} href={`/leaderboard/${e.slug}`}>
              <Card className="h-full transition-colors hover:bg-muted/50">
                <CardHeader>
                  <Trophy className="size-6 text-amber-500" />
                  <CardTitle>{localName(e, locale)}</CardTitle>
                  <CardDescription>{t("viewBoard")}</CardDescription>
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

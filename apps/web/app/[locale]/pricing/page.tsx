import type { PlanDto } from "@repo/types";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PlanCard } from "@/components/checkout/plan-card";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { serverApiUrl } from "@/lib/api/config";
import { pageMetadata } from "@/lib/metadata";

// Prices change rarely: regenerate at most every 5 minutes.
export const revalidate = 300;

type Props = { params: Promise<{ locale: "en" | "hi" }> };

async function plans(): Promise<PlanDto[]> {
  try {
    const res = await fetch(`${serverApiUrl()}/plans`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(5000),
    });
    return res.ok ? ((await res.json()) as { data: PlanDto[] }).data : [];
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return pageMetadata(locale, "/pricing", t("pricing"), { description: t("pricingDesc") });
}

export default async function PricingPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Pricing");
  const list = await plans();
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid max-w-5xl gap-8 px-4 py-12">
        <div className="max-w-2xl space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
          <p className="text-muted-foreground">{t("subtitle")}</p>
        </div>
        {list.length === 0 ? <p className="text-muted-foreground">{t("noPlans")}</p> : null}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {list.map((plan) => (
            <PlanCard key={plan.id} plan={plan} locale={locale} />
          ))}
        </div>
        <p className="text-sm text-muted-foreground">{t("secure")}</p>
      </main>
      <SiteFooter />
    </>
  );
}

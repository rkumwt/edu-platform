import { Button } from "@repo/ui/components/button";
import { CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { breadcrumbLd, JsonLd, organizationLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";
import { absoluteUrl, pageMetadata } from "@/lib/metadata";

type Props = { params: Promise<{ locale: "en" | "hi" }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return pageMetadata(locale, "/about", t("about"), { description: t("aboutDesc") });
}

export default async function AboutPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("About");
  const tn = await getTranslations("Nav");
  return (
    <>
      <JsonLd
        data={[
          organizationLd(),
          breadcrumbLd([
            [tn("home"), absoluteUrl(locale, "/")],
            [t("title"), absoluteUrl(locale, "/about")],
          ]),
        ]}
      />
      <SiteHeader />
      <main className="mx-auto grid max-w-3xl gap-10 px-4 py-12">
        <section className="grid gap-3">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{t("title")}</h1>
          <p className="text-lg text-muted-foreground">{t("lead")}</p>
        </section>
        <section className="grid gap-2">
          <h2 className="text-xl font-semibold">{t("whyTitle")}</h2>
          <p>{t("why")}</p>
        </section>
        <section className="grid gap-3">
          <h2 className="text-xl font-semibold">{t("offerTitle")}</h2>
          <ul className="grid gap-2">
            {(["o1", "o2", "o3", "o4"] as const).map((k) => (
              <li key={k} className="flex gap-2">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden /> {t(k)}
              </li>
            ))}
          </ul>
        </section>
        <section className="grid gap-2">
          <h2 className="text-xl font-semibold">{t("valuesTitle")}</h2>
          <p>{t("values")}</p>
        </section>
        <Button className="justify-self-start" asChild>
          <Link href="/contact">{t("cta")}</Link>
        </Button>
      </main>
      <SiteFooter />
    </>
  );
}

import type { Metadata } from "next";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { breadcrumbLd, JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { absoluteUrl, pageMetadata } from "@/lib/metadata";
import { SITE } from "@/lib/site";

export type LegalKey = "privacy" | "terms" | "refund";
export const LEGAL_PATHS: Record<LegalKey, string> = {
  privacy: "/privacy",
  terms: "/terms",
  refund: "/refund-policy",
};

export async function legalMetadata(locale: "en" | "hi", key: LegalKey): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: "Meta" });
  return pageMetadata(locale, LEGAL_PATHS[key], t(key), {
    description: t("legalDesc", { title: t(key) }),
  });
}

/**
 * Shell for the policy pages. Policies are written in English (the binding
 * version); the Hindi site shows a note saying so.
 */
export async function LegalPage({
  locale,
  page,
  children,
}: {
  locale: "en" | "hi";
  page: LegalKey;
  children: React.ReactNode;
}) {
  setRequestLocale(locale);
  const t = await getTranslations("Legal");
  const tm = await getTranslations("Meta");
  const tn = await getTranslations("Nav");
  const format = await getFormatter();
  const title = tm(page);
  return (
    <>
      <JsonLd
        data={breadcrumbLd([
          [tn("home"), absoluteUrl(locale, "/")],
          [title, absoluteUrl(locale, LEGAL_PATHS[page])],
        ])}
      />
      <SiteHeader />
      <main className="mx-auto grid max-w-3xl gap-6 px-4 py-12">
        <header className="grid gap-1">
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">
            {t("updated", {
              date: format.dateTime(new Date(SITE.policiesUpdated), { dateStyle: "long" }),
            })}
          </p>
        </header>
        {locale === "hi" ? (
          <p className="rounded-md border bg-muted/40 p-3 text-sm">{t("englishOnly")}</p>
        ) : null}
        <article
          lang="en"
          className="grid gap-4 leading-relaxed [&_h2]:mt-4 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ul]:grid [&_ul]:gap-1"
        >
          {children}
        </article>
      </main>
      <SiteFooter />
    </>
  );
}

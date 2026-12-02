import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { breadcrumbLd, JsonLd } from "@/components/json-ld";
import { ContactForm } from "@/components/marketing/contact-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { absoluteUrl, pageMetadata } from "@/lib/metadata";
import { SITE } from "@/lib/site";

type Props = { params: Promise<{ locale: "en" | "hi" }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return pageMetadata(locale, "/contact", t("contact"), { description: t("contactDesc") });
}

export default async function ContactPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Contact");
  const tn = await getTranslations("Nav");
  return (
    <>
      <JsonLd
        data={breadcrumbLd([
          [tn("home"), absoluteUrl(locale, "/")],
          [t("title"), absoluteUrl(locale, "/contact")],
        ])}
      />
      <SiteHeader />
      <main className="mx-auto grid max-w-5xl gap-10 px-4 py-12 lg:grid-cols-3">
        <div className="grid content-start gap-6 lg:col-span-2">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
            <p className="text-muted-foreground">{t("subtitle")}</p>
          </div>
          <ContactForm />
        </div>
        <aside className="grid content-start gap-4 text-sm">
          <h2 className="font-semibold">{t("direct")}</h2>
          <dl className="grid gap-3">
            <div>
              <dt className="text-muted-foreground">{t("emailUs")}</dt>
              <dd>
                <a href={`mailto:${SITE.email}`} className="hover:underline">
                  {SITE.email}
                </a>
              </dd>
            </div>
            {SITE.phone ? (
              <div>
                <dt className="text-muted-foreground">{t("phoneUs")}</dt>
                <dd>
                  <a href={`tel:${SITE.phone.replace(/\s/g, "")}`} className="hover:underline">
                    {SITE.phone}
                  </a>
                </dd>
              </div>
            ) : null}
            <div>
              <dt className="text-muted-foreground">{t("address")}</dt>
              <dd>
                {SITE.legalName}
                <br />
                {SITE.address}
              </dd>
            </div>
          </dl>
        </aside>
      </main>
      <SiteFooter />
    </>
  );
}

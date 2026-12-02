import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CheckoutView } from "@/components/checkout/checkout-view";
import { SiteHeader } from "@/components/site-header";

type Props = { params: Promise<{ locale: "en" | "hi"; planId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return { title: t("checkout"), robots: { index: false, follow: false } };
}

export default async function CheckoutPage({ params }: Props) {
  const { planId } = await params;
  return (
    <>
      <SiteHeader />
      <main className="px-4 py-12">
        <CheckoutView planId={planId} />
      </main>
    </>
  );
}

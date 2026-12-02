import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { QrScanner } from "@/components/qr/qr-scanner";

type Props = { params: Promise<{ locale: "en" | "hi" }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "QrScan" });
  return { title: t("title"), robots: { index: false } };
}

export default async function ScanPage() {
  const t = await getTranslations("QrScan");
  return (
    <div className="grid max-w-xl gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>
      <QrScanner />
    </div>
  );
}

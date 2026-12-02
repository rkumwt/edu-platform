import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/components/auth/auth-card";
import { QrLogin } from "@/components/qr/qr-login";
import { Link } from "@/i18n/navigation";
import { safeNext } from "@/lib/safe-path";

type Props = {
  params: Promise<{ locale: "en" | "hi" }>;
  searchParams: Promise<{ next?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "QrLogin" });
  return { title: t("title"), robots: { index: false } };
}

export default async function QrLoginPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { next } = await searchParams;
  const t = await getTranslations("QrLogin");
  const target = safeNext(next, `/${locale}/dashboard`);
  return (
    <AuthCard
      title={t("title")}
      description={t("subtitle")}
      footer={
        <Link
          href={next ? `/login?next=${encodeURIComponent(target)}` : "/login"}
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          {t("usePassword")}
        </Link>
      }
    >
      <QrLogin next={target} />
    </AuthCard>
  );
}

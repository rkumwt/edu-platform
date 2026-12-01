import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/components/auth/auth-card";
import { ForgotForm } from "@/components/auth/forgot-form";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/metadata";

type Props = { params: Promise<{ locale: "en" | "hi" }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return pageMetadata(locale, "/forgot-password", t("forgot"), { index: false });
}

export default async function ForgotPasswordPage() {
  const t = await getTranslations("Auth.forgot");
  return (
    <AuthCard
      title={t("title")}
      description={t("subtitle")}
      footer={
        <Link href="/login" className="underline-offset-4 hover:underline">
          {t("back")}
        </Link>
      }
    >
      <ForgotForm />
    </AuthCard>
  );
}

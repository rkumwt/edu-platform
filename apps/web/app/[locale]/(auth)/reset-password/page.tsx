import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/components/auth/auth-card";
import { FormAlert } from "@/components/auth/form-alert";
import { ResetForm } from "@/components/auth/reset-form";
import { pageMetadata } from "@/lib/metadata";

type Props = {
  params: Promise<{ locale: "en" | "hi" }>;
  searchParams: Promise<{ token?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return pageMetadata(locale, "/reset-password", t("reset"), { index: false });
}

export default async function ResetPasswordPage({ searchParams }: Props) {
  const { token } = await searchParams;
  const t = await getTranslations("Auth.reset");
  return (
    <AuthCard title={t("title")}>
      {token ? <ResetForm token={token} /> : <FormAlert message={t("missingToken")} />}
    </AuthCard>
  );
}

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/components/auth/auth-card";
import { FormAlert } from "@/components/auth/form-alert";
import { VerifyEmail } from "@/components/auth/verify-email";
import { pageMetadata } from "@/lib/metadata";

type Props = {
  params: Promise<{ locale: "en" | "hi" }>;
  searchParams: Promise<{ token?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return pageMetadata(locale, "/verify-email", t("verify"), { index: false });
}

export default async function VerifyEmailPage({ searchParams }: Props) {
  const { token } = await searchParams;
  const t = await getTranslations("Auth.verify");
  return (
    <AuthCard title={t("title")}>
      {token ? <VerifyEmail token={token} /> : <FormAlert message={t("missingToken")} />}
    </AuthCard>
  );
}

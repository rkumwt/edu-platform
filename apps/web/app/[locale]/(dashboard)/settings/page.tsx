import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DeleteAccountSection } from "@/components/settings/delete-account-section";
import { ExamsSection } from "@/components/settings/exams-section";
import { LanguageSection } from "@/components/settings/language-section";
import { NotificationsSection } from "@/components/settings/notifications-section";
import { LinkedAccountsSection } from "@/components/settings/linked-accounts-section";
import { OAuthResultToast } from "@/components/settings/oauth-result-toast";
import { PasswordSection } from "@/components/settings/password-section";
import { PrivacySection } from "@/components/settings/privacy-section";
import { SessionsSection } from "@/components/settings/sessions-section";
import { getExams } from "@/lib/api/server";

type Props = {
  params: Promise<{ locale: "en" | "hi" }>;
  searchParams: Promise<{ linked?: string; error?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return { title: t("settings") };
}

export default async function SettingsPage({ searchParams }: Props) {
  const { linked, error } = await searchParams;
  const [t, exams] = await Promise.all([getTranslations("Settings"), getExams()]);
  return (
    <div className="grid gap-6">
      <OAuthResultToast linked={linked} error={error} />
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <ExamsSection exams={exams} />
      <LanguageSection />
      <NotificationsSection />
      <PasswordSection />
      <LinkedAccountsSection />
      <SessionsSection />
      <PrivacySection />
      <DeleteAccountSection />
    </div>
  );
}

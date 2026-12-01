import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/metadata";
import { safeNext } from "@/lib/safe-path";

type Props = {
  params: Promise<{ locale: "en" | "hi" }>;
  searchParams: Promise<{ next?: string; error?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return pageMetadata(locale, "/login", t("login"));
}

export default async function LoginPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { next, error } = await searchParams;
  const t = await getTranslations("Auth");
  return (
    <AuthCard
      title={t("login.title")}
      description={t("login.subtitle")}
      footer={
        <span>
          {t("login.noAccount")}{" "}
          <Link
            href="/register"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            {t("login.createAccount")}
          </Link>
        </span>
      }
    >
      <LoginForm next={safeNext(next, `/${locale}/dashboard`)} initialError={error} />
    </AuthCard>
  );
}

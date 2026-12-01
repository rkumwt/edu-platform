import { referralCodeSchema } from "@repo/types";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import { AuthCard } from "@/components/auth/auth-card";
import { RegisterForm } from "@/components/auth/register-form";
import { Link } from "@/i18n/navigation";
import { REFERRAL_COOKIE } from "@/lib/api/config";
import { pageMetadata } from "@/lib/metadata";
import { safeNext } from "@/lib/safe-path";

type Props = {
  params: Promise<{ locale: "en" | "hi" }>;
  searchParams: Promise<{ ref?: string; next?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return pageMetadata(locale, "/register", t("register"));
}

export default async function RegisterPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { ref, next } = await searchParams;
  const t = await getTranslations("Auth");
  // ?ref= wins; otherwise the code remembered from an earlier referral link.
  const fromCookie = (await cookies()).get(REFERRAL_COOKIE)?.value;
  const code = referralCodeSchema.safeParse(ref ?? fromCookie);

  return (
    <AuthCard
      title={t("register.title")}
      description={t("register.subtitle")}
      footer={
        <span>
          {t("register.haveAccount")}{" "}
          <Link
            href="/login"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            {t("login.submit")}
          </Link>
        </span>
      }
    >
      <RegisterForm
        referralCode={code.success ? code.data : undefined}
        next={safeNext(next, `/${locale}/dashboard`)}
      />
    </AuthCard>
  );
}

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OnboardingForm } from "@/components/onboarding/onboarding-form";
import { redirect } from "@/i18n/navigation";
import { getExams, getMe } from "@/lib/api/server";
import { pageMetadata } from "@/lib/metadata";
import { safeNext } from "@/lib/safe-path";

type Props = { params: Promise<{ locale: "en" | "hi" }>; searchParams: Promise<{ next?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return pageMetadata(locale, "/onboarding", t("onboarding"), { index: false });
}

export default async function OnboardingPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { next } = await searchParams;
  const me = await getMe();
  if (!me)
    return redirect({
      href: { pathname: "/refresh", query: { next: `/${locale}/onboarding` } },
      locale,
    });
  const exams = await getExams();
  const t = await getTranslations("Onboarding");

  return (
    <main className="flex min-h-screen items-start justify-center bg-muted/40 px-4 py-10 sm:items-center">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle className="text-xl">
            <h1>{t("title")}</h1>
          </CardTitle>
          <CardDescription>{t("subtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <OnboardingForm exams={exams} me={me} next={safeNext(next, `/${locale}/dashboard`)} />
        </CardContent>
      </Card>
    </main>
  );
}

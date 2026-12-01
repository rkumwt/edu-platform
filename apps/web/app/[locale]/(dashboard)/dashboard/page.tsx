import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DashboardHome } from "@/components/dashboard/dashboard-home";

type Props = {
  params: Promise<{ locale: "en" | "hi" }>;
  searchParams: Promise<{ welcome?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return { title: t("dashboard") };
}

export default async function DashboardPage({ searchParams }: Props) {
  const { welcome } = await searchParams;
  return <DashboardHome welcome={welcome === "1"} />;
}

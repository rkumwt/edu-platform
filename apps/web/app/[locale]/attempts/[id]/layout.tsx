import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

// Client pages can't export metadata; this server layout gives the tab a title.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: "en" | "hi" }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return { title: t("attempt"), robots: { index: false, follow: false } };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

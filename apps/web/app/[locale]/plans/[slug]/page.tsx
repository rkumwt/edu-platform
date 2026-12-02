import type { PlanDto } from "@repo/types";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { PlanCard } from "@/components/checkout/plan-card";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { serverApiUrl } from "@/lib/api/config";
import { localName } from "@/lib/content";
import { pageMetadata } from "@/lib/metadata";

export const revalidate = 300;
type Props = { params: Promise<{ locale: "en" | "hi"; slug: string }> };

async function plan(slug: string): Promise<PlanDto | null> {
  const res = await fetch(`${serverApiUrl()}/plans/${encodeURIComponent(slug)}`, {
    next: { revalidate: 300 },
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  return res?.ok ? ((await res.json()) as { data: PlanDto }).data : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const p = await plan(slug);
  return p
    ? {
        ...pageMetadata(locale, `/plans/${slug}`, localName(p, locale)),
        description: p.description ?? undefined,
      }
    : {};
}

export default async function PlanPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const p = await plan(slug);
  if (!p) notFound();
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-md px-4 py-12">
        <PlanCard plan={p} locale={locale} />
      </main>
      <SiteFooter />
    </>
  );
}

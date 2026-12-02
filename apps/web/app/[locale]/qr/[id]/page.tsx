import { GraduationCap } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/components/auth/auth-card";
import { ApproveRequest } from "@/components/qr/approve-request";
import { Link } from "@/i18n/navigation";

type Props = { params: Promise<{ locale: "en" | "hi"; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "QrApprove" });
  return { title: t("title"), robots: { index: false } };
}

/** Opened by scanning the desktop's QR (signed-in only; see route-access). */
export default async function QrApprovePage({ params }: Props) {
  const { id } = await params;
  const [t, common] = await Promise.all([getTranslations("QrApprove"), getTranslations("Common")]);
  return (
    <div className="flex min-h-screen flex-col bg-muted/40">
      <header className="px-4 py-3">
        <Link href="/dashboard" className="flex items-center gap-2 font-semibold">
          <GraduationCap className="size-5" />
          {common("appName")}
        </Link>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-8 sm:items-center">
        <div className="w-full max-w-sm">
          <AuthCard title={t("title")} description={t("subtitle")}>
            <ApproveRequest id={id} />
          </AuthCard>
        </div>
      </main>
    </div>
  );
}

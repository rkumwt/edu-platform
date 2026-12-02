import type { ReferralCodeInfoDto } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Gift } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";
import { serverApiUrl } from "@/lib/api/config";

type Props = { params: Promise<{ locale: "en" | "hi"; code: string }> };

async function codeInfo(code: string): Promise<ReferralCodeInfoDto | null> {
  try {
    const res = await fetch(`${serverApiUrl()}/referrals/codes/${encodeURIComponent(code)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    return res.ok ? ((await res.json()) as { data: ReferralCodeInfoDto }).data : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  // Personal links: never indexed.
  return { title: t("invite"), robots: { index: false, follow: false } };
}

/** Landing page for share links. The proxy has already saved the code in a cookie. */
export default async function InvitePage({ params }: Props) {
  const { locale, code } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Invite");
  const info = await codeInfo(code);
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex max-w-md flex-col px-4 py-16">
        <Card>
          <CardHeader className="items-center text-center">
            <Gift className="mx-auto mb-2 size-10 text-primary" />
            <CardTitle className="text-2xl">
              <h1>
                {info
                  ? t(info.kind === "affiliate" ? "affiliateTitle" : "title", { name: info.name })
                  : t("invalidTitle")}
              </h1>
            </CardTitle>
            <CardDescription>
              {!info
                ? t("invalidBody")
                : info.discountPercent > 0
                  ? t("body", { percent: info.discountPercent })
                  : t("bodyNoDiscount")}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 text-center">
            <Button size="lg" asChild>
              <Link href="/register">{t("cta")}</Link>
            </Button>
            {info ? (
              <p className="text-xs text-muted-foreground">{t("code", { code: info.code })}</p>
            ) : null}
          </CardContent>
        </Card>
      </main>
    </>
  );
}

import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { redirect } from "@/i18n/navigation";
import { getMe } from "@/lib/api/server";

// Private area: never indexed, always rendered per request.
export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: "en" | "hi" }>;
}) {
  const { locale } = await params;
  const me = await getMe();
  // Access cookie present but session revoked/expired server-side: try a refresh.
  if (!me)
    return redirect({
      href: { pathname: "/refresh", query: { next: `/${locale}/dashboard` } },
      locale,
    });
  if (!me.profile.onboardingCompleted) {
    return redirect({ href: { pathname: "/onboarding" }, locale });
  }
  return <DashboardShell initialMe={me}>{children}</DashboardShell>;
}

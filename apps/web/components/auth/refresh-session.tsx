"use client";

import { Loader2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { refreshSession } from "@/lib/api/client";
import { safeNext } from "@/lib/safe-path";

/**
 * The proxy sends signed-in users here when their 15-minute access cookie
 * has expired but a refresh session exists. The browser (which holds the
 * path-scoped refresh cookie) refreshes, then goes back to where it was.
 */
export function RefreshSession() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const next = safeNext(params.get("next"), `/${locale}/dashboard`);
    void refreshSession().then((ok) => {
      router.replace(ok ? next : `/${locale}/login?next=${encodeURIComponent(next)}`);
      router.refresh();
    });
  }, [params, router, locale]);

  return (
    <main
      className="flex min-h-screen items-center justify-center gap-2 text-muted-foreground"
      role="status"
    >
      <Loader2 className="size-4 animate-spin" /> {t("refreshing")}
    </main>
  );
}

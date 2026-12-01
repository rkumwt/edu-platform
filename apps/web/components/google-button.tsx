"use client";

import { Button } from "@repo/ui/components/button";
import { useLocale, useTranslations } from "next-intl";
import { PUBLIC_API_URL } from "@/lib/api/config";

function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.3 6.6 2.3 12S6.6 21.8 12 21.8c5.8 0 9.6-4.1 9.6-9.8 0-.7-.1-1.2-.2-1.8H12z"
      />
    </svg>
  );
}

/**
 * Full-page navigation (not fetch) to the API, which redirects to Google and
 * back. `mode=link` connects Google to the signed-in account from settings.
 */
export function GoogleButton({
  next,
  referralCode,
  mode = "login",
  label,
}: {
  next: string;
  referralCode?: string;
  mode?: "login" | "link";
  label?: string;
}) {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const params = new URLSearchParams({
    redirect: next.startsWith(`/${locale}`) ? next : `/${locale}${next}`,
  });
  if (mode === "link") params.set("mode", "link");
  if (referralCode) params.set("ref", referralCode);

  return (
    <Button variant="outline" className="w-full" asChild>
      <a href={`${PUBLIC_API_URL}/auth/google?${params}`}>
        <GoogleLogo />
        {label ?? t("google")}
      </a>
    </Button>
  );
}

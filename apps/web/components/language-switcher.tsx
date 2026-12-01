"use client";

import { Button } from "@repo/ui/components/button";
import { Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Suspense, useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";

/** Toggles en ⇄ hi on the same page, keeping the query string. */
export function LanguageSwitcher() {
  // useSearchParams needs a Suspense boundary on prerendered pages.
  return (
    <Suspense
      fallback={
        <Button variant="ghost" size="sm" disabled>
          <Languages />
        </Button>
      }
    >
      <Switcher />
    </Suspense>
  );
}

function Switcher() {
  const locale = useLocale();
  const t = useTranslations("Common");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const next = locale === "en" ? "hi" : "en";

  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      aria-label={t("language")}
      onClick={() =>
        startTransition(() => {
          const query = Object.fromEntries(searchParams.entries());
          router.replace({ pathname, query }, { locale: next });
        })
      }
    >
      <Languages />
      {next === "hi" ? t("hindi") : t("english")}
    </Button>
  );
}

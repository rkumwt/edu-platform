"use client";

import { Button } from "@repo/ui/components/button";
import { useTranslations } from "next-intl";
import { useEffect } from "react";

/** Shown when a page fails to render (e.g. the API is unreachable). */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("Common");
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-lg font-medium">{t("somethingWrong")}</p>
      <Button onClick={reset}>{t("continue")}</Button>
    </main>
  );
}

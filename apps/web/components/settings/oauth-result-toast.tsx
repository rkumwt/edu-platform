"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { toast } from "@repo/ui/components/sonner";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useErrorMessage } from "@/lib/use-error-message";

/** Shows the result of "Connect Google" (?linked=google / ?error=CODE) once, then cleans the URL. */
export function OAuthResultToast({ linked, error }: { linked?: string; error?: string }) {
  const t = useTranslations("Settings");
  const toMessage = useErrorMessage();
  const router = useRouter();
  const pathname = usePathname();
  const done = useRef(false);

  useEffect(() => {
    if (done.current || (!linked && !error)) return;
    done.current = true;
    if (linked === "google") toast.success(t("googleLinked"));
    if (error) toast.error(toMessage(error));
    router.replace(pathname);
  }, [linked, error, t, toMessage, router, pathname]);

  return null;
}

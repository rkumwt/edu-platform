"use client";

import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { MailWarning } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "@repo/ui/components/sonner";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api/client";
import { useErrorMessage } from "@/lib/use-error-message";

export function VerifyBanner() {
  const t = useTranslations("Dashboard");
  const toMessage = useErrorMessage();
  const { data: me } = useMe();
  const resend = useMutation({
    mutationFn: () => api("/auth/resend-verification", { method: "POST" }),
    onSuccess: () => toast.success(t("resent")),
    onError: (err) => toast.error(toMessage(err)),
  });
  if (!me || me.emailVerified) return null;

  return (
    <Alert>
      <MailWarning />
      <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
        <span>{t("verifyBanner", { email: me.email })}</span>
        <Button
          size="sm"
          variant="outline"
          disabled={resend.isPending || resend.isSuccess}
          onClick={() => resend.mutate()}
        >
          {t("resend")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

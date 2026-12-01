"use client";

import { Button } from "@repo/ui/components/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "@repo/ui/components/sonner";
import { GoogleButton } from "@/components/google-button";
import { ME_KEY, useMe } from "@/hooks/use-me";
import { api } from "@/lib/api/client";
import { useErrorMessage } from "@/lib/use-error-message";
import { Section } from "./section";

export function LinkedAccountsSection() {
  const t = useTranslations("Settings");
  const locale = useLocale();
  const toMessage = useErrorMessage();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const unlink = useMutation({
    mutationFn: () => api("/auth/google", { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ME_KEY });
      toast.success(t("googleUnlinked"));
    },
    onError: (err) => toast.error(toMessage(err)),
  });
  if (!me) return null;
  const connected = me.linkedProviders.includes("google");

  return (
    <Section title={t("linked")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm">
          {connected ? t("googleConnected") : t("googleNotConnected")}
        </span>
        {connected ? (
          <Button
            variant="outline"
            size="sm"
            disabled={unlink.isPending}
            onClick={() => unlink.mutate()}
          >
            {t("disconnect")}
          </Button>
        ) : (
          <div className="w-full sm:w-auto">
            <GoogleButton mode="link" next={`/${locale}/settings`} label={t("connect")} />
          </div>
        )}
      </div>
    </Section>
  );
}

"use client";

import { Button } from "@repo/ui/components/button";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { ME_KEY } from "@/hooks/use-me";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import { useErrorMessage } from "@/lib/use-error-message";
import { FormAlert } from "./form-alert";

export function VerifyEmail({ token }: { token: string }) {
  const t = useTranslations("Auth.verify");
  const toMessage = useErrorMessage();
  const qc = useQueryClient();
  const [state, setState] = useState<{ status: "pending" | "done" | "error"; message?: string }>({
    status: "pending",
  });
  // Tokens are single-use: guard against React StrictMode running effects twice.
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    api("/auth/verify-email", { body: { token }, noRefresh: true })
      .then(() => {
        void qc.invalidateQueries({ queryKey: ME_KEY });
        setState({ status: "done" });
      })
      .catch((err: unknown) => setState({ status: "error", message: toMessage(err) }));
  }, [token, qc, toMessage]);

  if (state.status === "pending") {
    return (
      <p className="flex items-center gap-2 text-muted-foreground" role="status">
        <Loader2 className="size-4 animate-spin" /> {t("verifying")}
      </p>
    );
  }
  return (
    <>
      <FormAlert
        tone={state.status === "done" ? "success" : "error"}
        message={state.status === "done" ? t("done") : state.message}
      />
      <Button asChild>
        <Link href="/dashboard">{t("goDashboard")}</Link>
      </Button>
    </>
  );
}

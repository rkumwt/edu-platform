"use client";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@repo/ui/components/alert-dialog";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormAlert } from "@/components/auth/form-alert";
import { FormField } from "@/components/form-field";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api/client";
import { useErrorMessage } from "@/lib/use-error-message";
import { Section } from "./section";

export function DeleteAccountSection() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const qc = useQueryClient();
  const toMessage = useErrorMessage();
  const { data: me } = useMe();
  const [confirm, setConfirm] = useState("");
  const [password, setPassword] = useState("");
  const remove = useMutation({
    mutationFn: () =>
      api("/me", { method: "DELETE", body: { confirm, password: password || undefined } }),
    onSuccess: () => {
      qc.clear();
      router.replace(`/${locale}`);
      router.refresh();
    },
  });
  if (!me) return null;

  return (
    <Section title={t("Settings.danger")} description={t("Settings.dangerHint")} tone="danger">
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="destructive" className="justify-self-start">
            {t("Settings.deleteButton")}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Settings.deleteConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("Settings.deleteConfirmBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-4">
            <FormAlert message={remove.isError ? toMessage(remove.error) : null} />
            {me.hasPassword ? (
              <FormField id="deletePassword" label={t("Settings.deletePassword")}>
                <Input
                  id="deletePassword"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </FormField>
            ) : null}
            <FormField id="deleteConfirm" label="DELETE">
              <Input
                id="deleteConfirm"
                autoComplete="off"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </FormField>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Common.cancel")}</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={confirm !== "DELETE" || (me.hasPassword && !password) || remove.isPending}
              onClick={() => remove.mutate()}
            >
              {t("Settings.deleteConfirm")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  );
}

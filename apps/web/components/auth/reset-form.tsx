"use client";

import { setPasswordSchema } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FormField } from "@/components/form-field";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import { FormAlert } from "./form-alert";
import { useApiForm } from "./use-api-form";

export function ResetForm({ token }: { token: string }) {
  const t = useTranslations();
  const [done, setDone] = useState(false);
  const { form, formError, setFormError, handleApiError, fieldError } = useApiForm(
    setPasswordSchema,
    {
      defaultValues: { password: "" },
    },
  );
  const { register, handleSubmit, formState } = form;

  const onSubmit = handleSubmit(async ({ password }) => {
    setFormError(null);
    try {
      await api("/auth/reset-password", { body: { token, password }, noRefresh: true });
      setDone(true);
    } catch (err) {
      handleApiError(err);
    }
  });

  if (done) {
    return (
      <>
        <FormAlert tone="success" message={t("Auth.reset.done")} />
        <Button asChild>
          <Link href="/login">{t("Auth.login.submit")}</Link>
        </Button>
      </>
    );
  }
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <FormAlert message={formError} />
      <FormField
        id="password"
        label={t("Settings.newPassword")}
        error={fieldError("password")}
        hint={t("Auth.register.passwordHint")}
      >
        <Input
          id="password"
          type="password"
          autoComplete="new-password"
          {...register("password")}
        />
      </FormField>
      <Button type="submit" disabled={formState.isSubmitting}>
        {t("Auth.reset.submit")}
      </Button>
    </form>
  );
}

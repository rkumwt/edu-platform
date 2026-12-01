"use client";

import { forgotPasswordSchema } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FormField } from "@/components/form-field";
import { api } from "@/lib/api/client";
import { FormAlert } from "./form-alert";
import { useApiForm } from "./use-api-form";

export function ForgotForm() {
  const t = useTranslations();
  const [sent, setSent] = useState(false);
  const { form, formError, setFormError, handleApiError, fieldError } = useApiForm(
    forgotPasswordSchema,
    {
      defaultValues: { email: "" },
    },
  );
  const { register, handleSubmit, formState } = form;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await api("/auth/forgot-password", { body: values, noRefresh: true });
      setSent(true);
    } catch (err) {
      handleApiError(err);
    }
  });

  if (sent) return <FormAlert tone="success" message={t("Auth.forgot.sent")} />;
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <FormAlert message={formError} />
      <FormField id="email" label={t("Auth.email")} error={fieldError("email")}>
        <Input id="email" type="email" autoComplete="email" {...register("email")} />
      </FormField>
      <Button type="submit" disabled={formState.isSubmitting}>
        {t("Auth.forgot.submit")}
      </Button>
    </form>
  );
}

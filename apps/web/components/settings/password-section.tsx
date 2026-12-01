"use client";

import { changePasswordSchema, setPasswordSchema } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "@repo/ui/components/sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { useApiForm } from "@/components/auth/use-api-form";
import { FormField } from "@/components/form-field";
import { ME_KEY, useMe } from "@/hooks/use-me";
import { api } from "@/lib/api/client";
import { Section } from "./section";

function ChangePassword() {
  const t = useTranslations();
  const qc = useQueryClient();
  const { form, formError, setFormError, handleApiError, fieldError } = useApiForm(
    changePasswordSchema,
    {
      defaultValues: { currentPassword: "", newPassword: "" },
    },
  );
  const { register, handleSubmit, formState, reset } = form;
  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await api("/auth/password/change", { body: values });
      reset();
      void qc.invalidateQueries({ queryKey: ["sessions"] });
      toast.success(t("Settings.passwordChanged"));
    } catch (err) {
      handleApiError(err);
    }
  });
  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:max-w-sm" noValidate>
      <FormAlert message={formError} />
      <FormField
        id="currentPassword"
        label={t("Settings.currentPassword")}
        error={fieldError("currentPassword")}
      >
        <Input
          id="currentPassword"
          type="password"
          autoComplete="current-password"
          {...register("currentPassword")}
        />
      </FormField>
      <FormField
        id="newPassword"
        label={t("Settings.newPassword")}
        error={fieldError("newPassword")}
        hint={t("Auth.register.passwordHint")}
      >
        <Input
          id="newPassword"
          type="password"
          autoComplete="new-password"
          {...register("newPassword")}
        />
      </FormField>
      <Button type="submit" className="justify-self-start" disabled={formState.isSubmitting}>
        {t("Settings.changePassword")}
      </Button>
    </form>
  );
}

function SetPassword() {
  const t = useTranslations();
  const qc = useQueryClient();
  const { form, formError, setFormError, handleApiError, fieldError } = useApiForm(
    setPasswordSchema,
    {
      defaultValues: { password: "" },
    },
  );
  const { register, handleSubmit, formState } = form;
  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await api("/auth/password/set", { body: values });
      await qc.invalidateQueries({ queryKey: ME_KEY });
      toast.success(t("Settings.passwordSet"));
    } catch (err) {
      handleApiError(err);
    }
  });
  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:max-w-sm" noValidate>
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
      <Button type="submit" className="justify-self-start" disabled={formState.isSubmitting}>
        {t("Settings.setPasswordTitle")}
      </Button>
    </form>
  );
}

export function PasswordSection() {
  const t = useTranslations("Settings");
  const { data: me } = useMe();
  if (!me) return null;
  return me.hasPassword ? (
    <Section title={t("changePassword")}>
      <ChangePassword />
    </Section>
  ) : (
    <Section title={t("setPasswordTitle")} description={t("setPasswordHint")}>
      <SetPassword />
    </Section>
  );
}

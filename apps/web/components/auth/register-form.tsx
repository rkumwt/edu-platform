"use client";

import { type MeDto, registerSchema } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { FormField } from "@/components/form-field";
import { GoogleButton } from "@/components/google-button";
import { useSetMe } from "@/hooks/use-me";
import { api } from "@/lib/api/client";
import { OrDivider } from "./auth-card";
import { FormAlert } from "./form-alert";
import { useApiForm } from "./use-api-form";

export function RegisterForm({ referralCode, next }: { referralCode?: string; next: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const setMe = useSetMe();
  const { form, formError, setFormError, handleApiError, fieldError } = useApiForm(registerSchema, {
    defaultValues: { fullName: "", email: "", password: "", referralCode: referralCode ?? "" },
  });
  const { register, handleSubmit, formState } = form;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const me = await api<MeDto>("/auth/register", {
        body: {
          ...values,
          referralCode: values.referralCode || undefined,
          preferredLanguage: locale,
        },
        noRefresh: true,
      });
      setMe(me);
      // New accounts always go through onboarding first.
      router.replace(`/${locale}/onboarding?next=${encodeURIComponent(next)}`);
      router.refresh();
    } catch (err) {
      handleApiError(err);
    }
  });

  return (
    <>
      <FormAlert message={formError} />
      <GoogleButton next={next} referralCode={referralCode} />
      <OrDivider label={t("Common.or")} />
      <form onSubmit={onSubmit} className="grid gap-4" noValidate>
        <FormField id="fullName" label={t("Auth.fullName")} error={fieldError("fullName")}>
          <Input id="fullName" autoComplete="name" {...register("fullName")} />
        </FormField>
        <FormField id="email" label={t("Auth.email")} error={fieldError("email")}>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            {...register("email")}
          />
        </FormField>
        <FormField
          id="password"
          label={t("Auth.password")}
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
        <FormField
          id="referralCode"
          label={t("Auth.referralCode")}
          error={fieldError("referralCode")}
        >
          <Input
            id="referralCode"
            autoCapitalize="characters"
            className="uppercase"
            {...register("referralCode", { setValueAs: (v: string) => (v ? v : undefined) })}
          />
        </FormField>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? t("Common.loading") : t("Auth.register.submit")}
        </Button>
        <p className="text-center text-xs text-muted-foreground">{t("Auth.register.terms")}</p>
      </form>
    </>
  );
}

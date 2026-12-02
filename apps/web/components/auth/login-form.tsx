"use client";

import { loginSchema, type MeDto } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { QrCode } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { FormField } from "@/components/form-field";
import { GoogleButton } from "@/components/google-button";
import { useSetMe } from "@/hooks/use-me";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import { useErrorMessage } from "@/lib/use-error-message";
import { OrDivider } from "./auth-card";
import { FormAlert } from "./form-alert";
import { useApiForm } from "./use-api-form";

export function LoginForm({ next, initialError }: { next: string; initialError?: string }) {
  const t = useTranslations();
  const router = useRouter();
  const setMe = useSetMe();
  const toMessage = useErrorMessage();
  const { form, formError, setFormError, handleApiError, fieldError } = useApiForm(loginSchema, {
    defaultValues: { email: "", password: "" },
  });
  const { register, handleSubmit, formState } = form;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      setMe(await api<MeDto>("/auth/login", { body: values, noRefresh: true }));
      router.replace(next);
      router.refresh();
    } catch (err) {
      handleApiError(err);
    }
  });

  return (
    <>
      <FormAlert message={formError ?? (initialError ? toMessage(initialError) : null)} />
      <GoogleButton next={next} />
      {/* Desktop convenience: approve from the phone that's already signed in. */}
      <Button variant="outline" asChild className="hidden sm:inline-flex">
        <Link href={`/login/qr?next=${encodeURIComponent(next)}`}>
          <QrCode /> {t("QrLogin.cta")}
        </Link>
      </Button>
      <OrDivider label={t("Common.or")} />
      <form onSubmit={onSubmit} className="grid gap-4" noValidate>
        <FormField id="email" label={t("Auth.email")} error={fieldError("email")}>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            {...register("email")}
          />
        </FormField>
        <FormField id="password" label={t("Auth.password")} error={fieldError("password")}>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            {...register("password")}
          />
        </FormField>
        <div className="-mt-2 text-right text-sm">
          <Link
            href="/forgot-password"
            className="text-muted-foreground underline-offset-4 hover:underline"
          >
            {t("Auth.login.forgot")}
          </Link>
        </div>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? t("Common.loading") : t("Auth.login.submit")}
        </Button>
      </form>
    </>
  );
}

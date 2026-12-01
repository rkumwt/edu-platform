"use client";

import {
  type MeDto,
  RAJASTHAN_DISTRICTS,
  updateProfileSchema,
  type UsernameAvailability,
  usernameSchema,
} from "@repo/types";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { Input } from "@repo/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { Textarea } from "@repo/ui/components/textarea";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, XCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Controller, useWatch } from "react-hook-form";
import { toast } from "@repo/ui/components/sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { useApiForm } from "@/components/auth/use-api-form";
import { FormField } from "@/components/form-field";
import { useDebounced } from "@/hooks/use-debounced";
import { useMe, useSetMe } from "@/hooks/use-me";
import { api } from "@/lib/api/client";

const nullIfEmpty = (v: string) => (v.trim() === "" ? null : v);

function UsernameStatus({ value, current }: { value: string; current: string }) {
  const t = useTranslations("Profile");
  const debounced = useDebounced(value);
  const valid = usernameSchema.safeParse(debounced);
  const { data } = useQuery({
    queryKey: ["username-availability", debounced],
    queryFn: () =>
      api<UsernameAvailability>(
        `/me/username-availability?username=${encodeURIComponent(debounced)}`,
      ),
    enabled: valid.success && debounced.toLowerCase() !== current,
  });
  if (!debounced || debounced.toLowerCase() === current) return null;
  if (!valid.success) return <p className="text-sm text-destructive">{t("usernameInvalid")}</p>;
  if (!data) return null;
  return data.available ? (
    <p className="flex items-center gap-1 text-sm text-emerald-600">
      <CheckCircle2 className="size-4" /> {t("usernameAvailable")}
    </p>
  ) : (
    <p className="flex items-center gap-1 text-sm text-destructive">
      <XCircle className="size-4" />{" "}
      {data.reason === "reserved" ? t("usernameReserved") : t("usernameTaken")}
    </p>
  );
}

export function ProfileForm({ me }: { me: MeDto }) {
  const t = useTranslations();
  const locale = useLocale();
  const setMe = useSetMe();
  const p = me.profile;
  const { form, formError, setFormError, handleApiError, fieldError } = useApiForm(
    updateProfileSchema,
    {
      defaultValues: {
        fullName: p.fullName,
        username: p.username,
        bio: p.bio ?? "",
        phone: p.phone?.replace(/^\+91/, "") ?? "",
        qualification: p.qualification ?? "",
        district: (p.district ?? undefined) as never,
        city: p.city ?? "",
      },
    },
  );
  const { register, handleSubmit, control, formState, reset } = form;
  const username = useWatch({ control, name: "username" }) ?? "";
  // Compare against the latest saved username, not the one the page loaded with.
  const { data: live } = useMe();

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    // Only send what changed (PATCH semantics).
    const dirty = Object.fromEntries(
      Object.entries(values).filter(
        ([k]) => formState.dirtyFields[k as keyof typeof formState.dirtyFields],
      ),
    );
    if (Object.keys(dirty).length === 0) return;
    try {
      const updated = await api<MeDto>("/me/profile", { method: "PATCH", body: dirty });
      setMe(updated);
      reset(values, { keepValues: true });
      toast.success(t("Common.saved"));
    } catch (err) {
      handleApiError(err);
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Profile.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          <FormAlert message={formError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="fullName" label={t("Auth.fullName")} error={fieldError("fullName")}>
              <Input id="fullName" autoComplete="name" {...register("fullName")} />
            </FormField>
            <FormField id="username" label={t("Profile.username")} error={fieldError("username")}>
              <Input
                id="username"
                autoComplete="username"
                autoCapitalize="none"
                {...register("username")}
              />
              <UsernameStatus value={username} current={live?.profile.username ?? p.username} />
            </FormField>
          </div>
          <FormField id="bio" label={t("Profile.bio")} error={fieldError("bio")}>
            <Textarea
              id="bio"
              rows={3}
              maxLength={300}
              {...register("bio", { setValueAs: nullIfEmpty })}
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="phone" label={t("Profile.phone")} error={fieldError("phone")}>
              <Input
                id="phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                {...register("phone", { setValueAs: nullIfEmpty })}
              />
            </FormField>
            <FormField
              id="qualification"
              label={t("Profile.qualification")}
              error={fieldError("qualification")}
            >
              <Input
                id="qualification"
                {...register("qualification", { setValueAs: nullIfEmpty })}
              />
            </FormField>
            <FormField id="district" label={t("Profile.district")} error={fieldError("district")}>
              <Controller
                control={control}
                name="district"
                render={({ field }) => (
                  <Select value={field.value ?? undefined} onValueChange={field.onChange}>
                    <SelectTrigger id="district" className="w-full">
                      <SelectValue placeholder={t("Onboarding.districtPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {RAJASTHAN_DISTRICTS.map((d) => (
                        <SelectItem key={d.slug} value={d.slug}>
                          {locale === "hi" ? d.hi : d.en}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
            <FormField id="city" label={t("Profile.city")} error={fieldError("city")}>
              <Input
                id="city"
                autoComplete="address-level2"
                {...register("city", { setValueAs: nullIfEmpty })}
              />
            </FormField>
          </div>
          <Button
            type="submit"
            className="justify-self-start"
            disabled={formState.isSubmitting || !formState.isDirty}
          >
            {formState.isSubmitting ? t("Common.saving") : t("Common.save")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

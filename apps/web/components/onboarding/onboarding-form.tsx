"use client";

import { type ExamSummary, type MeDto, onboardingSchema, RAJASTHAN_DISTRICTS } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import { Checkbox } from "@repo/ui/components/checkbox";
import { Label } from "@repo/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@repo/ui/components/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Controller } from "react-hook-form";
import { FormAlert } from "@/components/auth/form-alert";
import { useApiForm } from "@/components/auth/use-api-form";
import { useSetMe } from "@/hooks/use-me";
import { api } from "@/lib/api/client";

export function OnboardingForm({
  exams,
  me,
  next,
}: {
  exams: ExamSummary[];
  me: MeDto;
  next: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const setMe = useSetMe();
  const { form, formError, setFormError, handleApiError, fieldError } = useApiForm(
    onboardingSchema,
    {
      defaultValues: {
        targetExamIds: me.targetExams.map((e) => e.id),
        preferredLanguage: me.profile.preferredLanguage,
        district: (me.profile.district ?? undefined) as never,
      },
    },
  );
  const { control, handleSubmit, formState } = form;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const updated = await api<MeDto>("/me/onboarding", { body: values });
      setMe(updated);
      // Switch the UI to the language they picked.
      const target =
        updated.profile.preferredLanguage !== locale
          ? next.replace(/^\/(en|hi)/, `/${updated.profile.preferredLanguage}`)
          : next;
      router.replace(target);
      router.refresh();
    } catch (err) {
      handleApiError(err);
    }
  });

  return (
    <form onSubmit={onSubmit} className="grid gap-6" noValidate>
      <FormAlert message={formError} />

      <fieldset className="grid gap-3">
        <legend className="mb-3 text-sm font-medium">{t("Onboarding.examsLabel")}</legend>
        <Controller
          control={control}
          name="targetExamIds"
          render={({ field }) => (
            <div className="grid gap-2">
              {exams.map((exam) => {
                const checked = field.value?.includes(exam.id) ?? false;
                return (
                  <Label
                    key={exam.id}
                    className="flex cursor-pointer items-center gap-3 rounded-md border p-3 font-normal has-[[data-state=checked]]:border-primary"
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(on) =>
                        field.onChange(
                          on
                            ? [...(field.value ?? []), exam.id]
                            : field.value?.filter((id) => id !== exam.id),
                        )
                      }
                    />
                    {locale === "hi" ? exam.nameHi : exam.name}
                  </Label>
                );
              })}
            </div>
          )}
        />
        {fieldError("targetExamIds") ? (
          <p role="alert" className="text-sm text-destructive">
            {fieldError("targetExamIds")}
          </p>
        ) : null}
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="mb-3 text-sm font-medium">{t("Onboarding.languageLabel")}</legend>
        <Controller
          control={control}
          name="preferredLanguage"
          render={({ field }) => (
            <RadioGroup
              value={field.value}
              onValueChange={field.onChange}
              className="grid grid-cols-2 gap-2"
            >
              {(["en", "hi"] as const).map((lang) => (
                <Label
                  key={lang}
                  className="flex cursor-pointer items-center gap-3 rounded-md border p-3 font-normal"
                >
                  <RadioGroupItem value={lang} />
                  {lang === "en" ? t("Common.english") : t("Common.hindi")}
                </Label>
              ))}
            </RadioGroup>
          )}
        />
      </fieldset>

      <div className="grid gap-2">
        <Label htmlFor="district">{t("Onboarding.districtLabel")}</Label>
        <Controller
          control={control}
          name="district"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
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
        {fieldError("district") ? (
          <p role="alert" className="text-sm text-destructive">
            {fieldError("district")}
          </p>
        ) : null}
      </div>

      <Button type="submit" size="lg" disabled={formState.isSubmitting}>
        {formState.isSubmitting ? t("Common.saving") : t("Onboarding.submit")}
      </Button>
    </form>
  );
}

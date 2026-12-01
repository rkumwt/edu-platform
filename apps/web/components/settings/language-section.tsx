"use client";

import type { MeDto } from "@repo/types";
import { Label } from "@repo/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@repo/ui/components/radio-group";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "@repo/ui/components/sonner";
import { useMe, useSetMe } from "@/hooks/use-me";
import { usePathname, useRouter } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import { useErrorMessage } from "@/lib/use-error-message";
import { Section } from "./section";

/** Saves the preferred language (used for emails) and switches the UI to it. */
export function LanguageSection() {
  const t = useTranslations();
  const toMessage = useErrorMessage();
  const { data: me } = useMe();
  const setMe = useSetMe();
  const router = useRouter();
  const pathname = usePathname();
  const save = useMutation({
    mutationFn: (preferredLanguage: "en" | "hi") =>
      api<MeDto>("/me/profile", { method: "PATCH", body: { preferredLanguage } }),
    onSuccess: (updated) => {
      setMe(updated);
      router.replace(pathname, { locale: updated.profile.preferredLanguage });
    },
    onError: (err) => toast.error(toMessage(err)),
  });
  if (!me) return null;

  return (
    <Section title={t("Settings.language")}>
      <RadioGroup
        value={me.profile.preferredLanguage}
        onValueChange={(v) => save.mutate(v as "en" | "hi")}
        className="grid grid-cols-2 gap-2 sm:max-w-sm"
        disabled={save.isPending}
      >
        {(["en", "hi"] as const).map((lang) => (
          <Label key={lang} className="flex items-center gap-3 rounded-md border p-3 font-normal">
            <RadioGroupItem value={lang} />
            {lang === "en" ? t("Common.english") : t("Common.hindi")}
          </Label>
        ))}
      </RadioGroup>
    </Section>
  );
}

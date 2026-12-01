"use client";

import type { MeDto } from "@repo/types";
import { Label } from "@repo/ui/components/label";
import { Switch } from "@repo/ui/components/switch";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "@repo/ui/components/sonner";
import { useMe, useSetMe } from "@/hooks/use-me";
import { api } from "@/lib/api/client";
import { useErrorMessage } from "@/lib/use-error-message";
import { Section } from "./section";

const FLAGS = ["isPublic", "showScores", "showDistrict", "showOnLeaderboard"] as const;
type Flag = (typeof FLAGS)[number];

/** Each switch saves immediately. */
export function PrivacySection() {
  const t = useTranslations("Settings");
  const toMessage = useErrorMessage();
  const { data: me } = useMe();
  const setMe = useSetMe();
  const save = useMutation({
    mutationFn: (patch: Partial<Record<Flag, boolean>>) =>
      api<MeDto>("/me/profile", { method: "PATCH", body: patch }),
    onSuccess: setMe,
    onError: (err) => toast.error(toMessage(err)),
  });
  if (!me) return null;

  return (
    <Section title={t("privacy")}>
      {FLAGS.map((flag) => (
        <div key={flag} className="flex items-center justify-between gap-4">
          <Label htmlFor={flag} className="grid gap-1 font-normal">
            <span className="font-medium">{t(flag)}</span>
            {flag === "isPublic" ? (
              <span className="text-sm text-muted-foreground">{t("isPublicHint")}</span>
            ) : null}
          </Label>
          <Switch
            id={flag}
            checked={me.profile[flag]}
            disabled={save.isPending}
            onCheckedChange={(checked) => save.mutate({ [flag]: checked })}
          />
        </div>
      ))}
    </Section>
  );
}

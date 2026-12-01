"use client";

import type { ExamSummary, MeDto } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import { Checkbox } from "@repo/ui/components/checkbox";
import { Label } from "@repo/ui/components/label";
import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "@repo/ui/components/sonner";
import { useMe, useSetMe } from "@/hooks/use-me";
import { api } from "@/lib/api/client";
import { useErrorMessage } from "@/lib/use-error-message";
import { Section } from "./section";

export function ExamsSection({ exams }: { exams: ExamSummary[] }) {
  const t = useTranslations();
  const locale = useLocale();
  const toMessage = useErrorMessage();
  const { data: me } = useMe();
  const setMe = useSetMe();
  const [selected, setSelected] = useState<string[]>(me?.targetExams.map((e) => e.id) ?? []);
  const save = useMutation({
    mutationFn: () =>
      api<MeDto>("/me/target-exams", { method: "PUT", body: { examIds: selected } }),
    onSuccess: (updated) => {
      setMe(updated);
      toast.success(t("Common.saved"));
    },
    onError: (err) => toast.error(toMessage(err)),
  });

  return (
    <Section id="exams" title={t("Dashboard.myExams")} description={t("Onboarding.examsLabel")}>
      <div className="grid gap-2">
        {exams.map((exam) => (
          <Label key={exam.id} className="flex items-center gap-3 font-normal">
            <Checkbox
              checked={selected.includes(exam.id)}
              onCheckedChange={(on) =>
                setSelected((s) => (on ? [...s, exam.id] : s.filter((id) => id !== exam.id)))
              }
            />
            {locale === "hi" ? exam.nameHi : exam.name}
          </Label>
        ))}
      </div>
      <Button
        className="justify-self-start"
        size="sm"
        disabled={selected.length === 0 || save.isPending}
        onClick={() => save.mutate()}
      >
        {save.isPending ? t("Common.saving") : t("Common.save")}
      </Button>
    </Section>
  );
}

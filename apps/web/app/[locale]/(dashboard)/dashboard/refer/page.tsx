"use client";

import type { ReferralSummaryDto } from "@repo/types";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Input } from "@repo/ui/components/input";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, MessageCircle } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { api } from "@/lib/api/client";

function CopyField({ id, label, value }: { id: string; label: string; value: string }) {
  const t = useTranslations("Refer");
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="flex gap-2">
        <Input
          id={id}
          readOnly
          value={value}
          className="font-mono"
          onFocus={(e) => e.target.select()}
        />
        <Button
          variant="outline"
          onClick={() => {
            void navigator.clipboard.writeText(value).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            });
          }}
        >
          {copied ? <Check /> : <Copy />} {copied ? t("copied") : t("copy")}
        </Button>
      </div>
    </div>
  );
}

export default function ReferPage() {
  const t = useTranslations("Refer");
  const locale = useLocale();
  const format = useFormatter();
  const q = useQuery({
    queryKey: ["my-referrals"],
    queryFn: () => api<ReferralSummaryDto>("/me/referrals"),
  });
  // Rendered only after the query loads in the browser, so window is available.
  const origin = typeof window === "undefined" ? "" : window.location.origin;

  const s = q.data;
  if (!s) return null;
  const link = `${origin}${locale === "hi" ? "/hi" : ""}${s.path}`;
  const share = `https://wa.me/?text=${encodeURIComponent(
    t("shareText", { percent: s.refereeDiscountPercent, link }),
  )}`;
  const stat = (label: string, value: number) => (
    <div className="rounded-md border p-3 text-center">
      <p className="text-2xl font-semibold">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">
          {t("subtitle", { percent: s.refereeDiscountPercent, points: s.rewardPoints })}
        </p>
      </div>
      <Card>
        <CardContent className="grid gap-4">
          <CopyField id="ref-link" label={t("yourLink")} value={link} />
          <CopyField id="ref-code" label={t("yourCode")} value={s.code} />
          <Button asChild className="w-fit bg-[#25D366] text-white hover:bg-[#1ebe5b]">
            <a href={share} target="_blank" rel="noopener noreferrer">
              <MessageCircle /> {t("whatsapp")}
            </a>
          </Button>
        </CardContent>
      </Card>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stat(t("statSignedUp"), s.stats.signedUp)}
        {stat(t("statQualified"), s.stats.qualified)}
        {stat(t("statRewarded"), s.stats.rewarded)}
        {stat(t("statPoints"), s.stats.pointsEarned)}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{t("how")}</CardTitle>
          <CardDescription>{t("rules")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>{t("step1")}</li>
            <li>{t("step2", { percent: s.refereeDiscountPercent })}</li>
            <li>{t("step3", { days: s.holdDays, points: s.rewardPoints })}</li>
          </ol>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("recent")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2">
          {s.recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("none")}</p>
          ) : null}
          {s.recent.map((r, i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-2 rounded-md border p-3 text-sm"
            >
              <span>
                <span className="font-medium">{r.name}</span>{" "}
                <span className="text-muted-foreground">
                  · {format.dateTime(new Date(r.joinedAt), { dateStyle: "medium" })}
                </span>
              </span>
              <Badge variant={r.status === "rewarded" ? "default" : "outline"}>
                {t(`status_${r.status}`)}
                {r.rewardPoints ? ` +${r.rewardPoints}` : ""}
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

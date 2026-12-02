"use client";

import { type RewardSettings } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";
import { Input } from "@repo/ui/components/input";
import { toast } from "@repo/ui/components/sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ErrorBox, Field } from "@/components/auth/field";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { api, errorMessage } from "@/lib/api";

const FIELDS: { key: keyof RewardSettings; label: string; hint: string }[] = [
  {
    key: "referral_reward_points",
    label: "Referral reward (points)",
    hint: "Paid to the referrer after the referee's first paid order",
  },
  {
    key: "referral_hold_days",
    label: "Reward hold (days)",
    hint: "Should cover your refund window",
  },
  { key: "referee_discount_percent", label: "Referee first-plan discount (%)", hint: "0–90" },
  { key: "point_value_paise", label: "Value of 1 point (paise)", hint: "100 = ₹1" },
  {
    key: "max_redeem_percent",
    label: "Max share payable with points (%)",
    hint: "0–90; 0 turns redemption off",
  },
  {
    key: "points_expiry_days",
    label: "Points expire after (days)",
    hint: "Counted from when they're earned",
  },
];

function SettingsForm({ initial }: { initial: RewardSettings }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<Record<string, string>>(
    Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, String(v)])),
  );
  const save = useMutation({
    mutationFn: () =>
      api<RewardSettings>("/admin/rewards/settings", {
        method: "PUT",
        body: Object.fromEntries(Object.entries(form).map(([k, v]) => [k, Number(v)])),
      }),
    onSuccess: (data) => {
      qc.setQueryData(["reward-settings"], data);
      toast.success("Settings saved");
    },
  });
  return (
    <Card className="max-w-2xl">
      <CardContent>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <div className="sm:col-span-2">
            <ErrorBox message={save.isError ? errorMessage(save.error) : null} />
          </div>
          {FIELDS.map((f) => (
            <Field key={f.key} id={`s-${f.key}`} label={f.label} hint={f.hint}>
              <Input
                id={`s-${f.key}`}
                type="number"
                min={0}
                value={form[f.key]}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              />
            </Field>
          ))}
          <div className="sm:col-span-2">
            <Button type="submit" disabled={save.isPending}>
              Save settings
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function RewardSettingsPage() {
  const can = useCan("settings.manage");
  const q = useQuery({
    queryKey: ["reward-settings"],
    queryFn: () => api<RewardSettings>("/admin/rewards/settings"),
    enabled: can,
  });
  if (!can) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Referral & points settings"
        description="Changes apply to new orders and new rewards; existing orders keep the rates they were made with."
      />
      {q.data ? <SettingsForm initial={q.data} /> : null}
    </>
  );
}

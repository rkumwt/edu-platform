"use client";

import { Coins } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { usePoints } from "./use-points";

/** Header badge with the student's points balance. */
export function PointsBadge() {
  const t = useTranslations("Points");
  const { data } = usePoints();
  if (!data) return null;
  return (
    <Link
      href="/dashboard/points"
      className="flex items-center gap-1 rounded-full border px-2.5 py-1 text-sm font-medium hover:bg-muted"
      aria-label={t("badge", { points: data.balance })}
      data-testid="points-badge"
    >
      <Coins className="size-4 text-amber-500" />
      {data.balance}
    </Link>
  );
}

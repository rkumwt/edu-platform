"use client";

import { formatInr, type OrderDto, type SubscriptionDto } from "@repo/types";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import { PUBLIC_API_URL } from "@/lib/api/config";
import { localName } from "@/lib/content";

export default function OrdersPage() {
  const t = useTranslations("Orders");
  const locale = useLocale();
  const format = useFormatter();
  const orders = useQuery({
    queryKey: ["my-orders"],
    queryFn: () => api<OrderDto[]>("/me/orders"),
  });
  const subs = useQuery({
    queryKey: ["my-subscriptions"],
    queryFn: () => api<SubscriptionDto[]>("/me/subscriptions"),
  });
  const active = (subs.data ?? []).filter((s) => s.active);
  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium" });

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <Card>
        <CardHeader>
          <CardTitle>{t("subscription")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          {active.length === 0 ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">{t("noSubscription")}</span>
              <Button asChild size="sm">
                <Link href="/pricing">{t("seePlans")}</Link>
              </Button>
            </div>
          ) : (
            active.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
              >
                <span>
                  <span className="font-medium">{localName(s.plan, locale)}</span>
                  {s.source === "manual" ? (
                    <Badge variant="outline" className="ml-2">
                      {t("manual")}
                    </Badge>
                  ) : null}
                </span>
                <span className="text-sm text-muted-foreground">
                  {t("activeUntil", { date: date(s.endsAt) })}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("history")}</CardTitle>
        </CardHeader>
        <CardContent>
          {orders.data?.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("none")}</p>
          ) : null}
          <ul className="divide-y">
            {(orders.data ?? []).map((o) => (
              <li
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
              >
                <span>
                  <span className="font-medium">{localName(o.plan, locale)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {date(o.createdAt)} {o.receiptNo ? `· ${o.receiptNo}` : ""}
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-medium">{formatInr(o.amountPaise)}</span>
                  <Badge
                    variant={
                      o.status === "paid"
                        ? "default"
                        : o.status === "refunded"
                          ? "secondary"
                          : "outline"
                    }
                  >
                    {t(`status_${o.status}`)}
                  </Badge>
                  {o.receiptNo ? (
                    <Button asChild variant="ghost" size="sm">
                      <a href={`${PUBLIC_API_URL}/me/orders/${o.id}/receipt.pdf`}>
                        <Download /> {t("receipt")}
                      </a>
                    </Button>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

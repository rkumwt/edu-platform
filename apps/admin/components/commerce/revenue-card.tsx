"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { useQuery } from "@tanstack/react-query";
import { useCan } from "@/hooks/use-admin";
import { api } from "@/lib/api";
import { formatInr } from "./money";

interface Stats {
  revenuePaise: number;
  revenue30dPaise: number;
  paidOrders: number;
  paidOrders30d: number;
  refundedPaise: number;
  activeSubscriptions: number;
  daily: { day: string; paise: number; orders: number }[];
}

/** Revenue at a glance (net of refunds) with a 30-day bar strip. */
export function RevenueCard() {
  const can = useCan("orders.read");
  const stats = useQuery({
    queryKey: ["commerce-stats"],
    queryFn: () => api<Stats>("/admin/commerce/stats"),
    enabled: can,
  });
  if (!can || !stats.data) return null;
  const s = stats.data;
  const max = Math.max(1, ...s.daily.map((d) => d.paise));
  const tile = (label: string, value: string, sub?: string) => (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl">{value}</CardTitle>
        {sub ? <CardDescription>{sub}</CardDescription> : null}
      </CardHeader>
    </Card>
  );
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tile("Revenue (30 days)", formatInr(s.revenue30dPaise), `${s.paidOrders30d} orders`)}
        {tile("Revenue (all time)", formatInr(s.revenuePaise), `${s.paidOrders} orders`)}
        {tile("Refunded", formatInr(s.refundedPaise))}
        {tile("Active subscriptions", String(s.activeSubscriptions))}
      </div>
      {s.daily.length ? (
        <Card>
          <CardHeader>
            <CardDescription>Daily revenue, last 30 days (IST)</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-24 items-end gap-1" role="img" aria-label="Daily revenue bars">
              {s.daily.map((d) => (
                <div
                  key={d.day}
                  className="flex-1 rounded-t bg-primary/80"
                  style={{ height: `${Math.max(4, (d.paise / max) * 100)}%` }}
                  title={`${d.day}: ${formatInr(d.paise)} (${d.orders})`}
                />
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

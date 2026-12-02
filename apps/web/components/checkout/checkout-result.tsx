"use client";

import type { OrderDto, SubscriptionDto } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { ME_KEY } from "@/hooks/use-me";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import { PUBLIC_API_URL } from "@/lib/api/config";

/**
 * After checkout. The verify call usually confirms instantly; if the
 * gateway is still capturing, poll until the webhook marks the order paid.
 */
export function CheckoutResult({ kind }: { kind: "success" | "failed" }) {
  const t = useTranslations("Checkout");
  const format = useFormatter();
  const orderId = useSearchParams().get("order") ?? "";
  const qc = useQueryClient();
  const order = useQuery({
    queryKey: ["order", orderId],
    queryFn: () => api<OrderDto>(`/me/orders/${orderId}`),
    enabled: !!orderId,
    refetchInterval: (q) =>
      kind === "success" && q.state.data?.status !== "paid" && q.state.dataUpdateCount < 30
        ? 2000
        : false,
  });
  const subs = useQuery({
    queryKey: ["my-subscriptions"],
    queryFn: () => api<SubscriptionDto[]>("/me/subscriptions"),
    enabled: order.data?.status === "paid",
  });

  useEffect(() => {
    if (order.data?.status === "paid") void qc.invalidateQueries({ queryKey: ME_KEY });
  }, [order.data?.status, qc]);

  if (kind === "failed" || order.data?.status === "failed") {
    return (
      <Card className="mx-auto max-w-md text-center">
        <CardHeader>
          <XCircle className="mx-auto size-10 text-destructive" />
          <CardTitle>{t("failedTitle")}</CardTitle>
          <CardDescription>{t("failedBody")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href="/pricing">{t("tryAgain")}</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }
  if (order.data?.status !== "paid") {
    return (
      <Card className="mx-auto max-w-md text-center">
        <CardHeader>
          <Loader2 className="mx-auto size-8 animate-spin" />
          <CardTitle>{t("processing")}</CardTitle>
          {(qc.getQueryState(["order", orderId])?.dataUpdateCount ?? 0) > 10 ? (
            <CardDescription>{t("processingSlow")}</CardDescription>
          ) : null}
        </CardHeader>
      </Card>
    );
  }
  const until = subs.data?.find((s) => s.active)?.endsAt;
  return (
    <Card className="mx-auto max-w-md text-center">
      <CardHeader>
        <CheckCircle2 className="mx-auto size-10 text-emerald-600" />
        <CardTitle>{t("successTitle")}</CardTitle>
        {until ? (
          <CardDescription>
            {t("successBody", { date: format.dateTime(new Date(until), { dateStyle: "long" }) })}
          </CardDescription>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-wrap justify-center gap-2">
        <Button asChild>
          <Link href="/tests">{t("goTests")}</Link>
        </Button>
        <Button asChild variant="outline">
          <a href={`${PUBLIC_API_URL}/me/orders/${order.data.id}/receipt.pdf`}>{t("receipt")}</a>
        </Button>
      </CardContent>
    </Card>
  );
}

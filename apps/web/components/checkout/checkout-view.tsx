"use client";

import { type CheckoutOrderDto, formatInr, type PlanDto } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { FormAlert } from "@/components/auth/form-alert";
import { useMe } from "@/hooks/use-me";
import { useRouter } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import { localName } from "@/lib/content";
import { useErrorMessage } from "@/lib/use-error-message";
import { loadRazorpay } from "./razorpay";

type Verified = { status: "paid" | "processing" | "failed" };

export function CheckoutView({ planId }: { planId: string }) {
  const t = useTranslations("Checkout");
  const tPricing = useTranslations("Pricing");
  const locale = useLocale();
  const router = useRouter();
  const toMessage = useErrorMessage();
  const { data: me } = useMe();
  const plans = useQuery({ queryKey: ["plans"], queryFn: () => api<PlanDto[]>("/plans") });
  const plan = plans.data?.find((p) => p.id === planId);
  const [mockOrder, setMockOrder] = useState<CheckoutOrderDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const finish = async (orderId: string, paymentId: string, signature: string) => {
    try {
      const r = await api<Verified>(`/orders/${orderId}/verify`, {
        body: { paymentId, signature },
      });
      router.replace(
        r.status === "failed"
          ? `/checkout/failed?order=${orderId}`
          : `/checkout/success?order=${orderId}`,
      );
    } catch (err) {
      setError(toMessage(err));
    }
  };

  const resend = useMutation({
    mutationFn: () => api("/auth/resend-verification", { method: "POST" }),
  });
  const pay = useMutation({
    mutationFn: () => api<CheckoutOrderDto>("/orders", { body: { planId } }),
    onSuccess: async (order) => {
      if (order.gateway === "mock") {
        setMockOrder(order);
        return;
      }
      await loadRazorpay();
      const rzp = new window.Razorpay!({
        key: order.keyId!,
        order_id: order.gatewayOrderId,
        amount: order.amountPaise,
        currency: order.currency,
        name: "RPSC Exam Prep",
        description: order.planName,
        prefill: order.prefill,
        theme: { color: "#171717" },
        handler: (r) => void finish(order.orderId, r.razorpay_payment_id, r.razorpay_signature),
        modal: { ondismiss: () => setError(t("cancelled")) },
      });
      rzp.on("payment.failed", () => router.replace(`/checkout/failed?order=${order.orderId}`));
      rzp.open();
    },
    onError: (err) => setError(toMessage(err)),
  });

  const mockPay = useMutation({
    mutationFn: (outcome: "captured" | "failed") =>
      api<{ paymentId: string; signature: string }>("/payments/mock/checkout", {
        body: { orderId: mockOrder!.orderId, outcome },
      }),
    onSuccess: (r) => void finish(mockOrder!.orderId, r.paymentId, r.signature),
    onError: (err) => setError(toMessage(err)),
  });

  if (plans.isError) return <FormAlert message={toMessage(plans.error)} />;
  if (!plan || !me) return null;
  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-xl">
          <h1>{t("title")}</h1>
        </CardTitle>
        <CardDescription>{localName(plan, locale)}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <dl className="grid gap-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">{t("plan")}</dt>
            <dd>{localName(plan, locale)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{t("access")}</dt>
            <dd className="text-right">{t("accessDays", { count: plan.durationDays })}</dd>
          </div>
          <div className="flex justify-between border-t pt-2 text-base font-semibold">
            <dt>{t("total")}</dt>
            <dd>{formatInr(plan.pricePaise)}</dd>
          </div>
        </dl>
        <FormAlert message={error} />
        {!me.emailVerified ? (
          <>
            <FormAlert message={t("verifyEmailFirst")} />
            <Button
              variant="outline"
              disabled={resend.isPending || resend.isSuccess}
              onClick={() => resend.mutate()}
            >
              {t("resend")}
            </Button>
          </>
        ) : (
          <Button
            size="lg"
            disabled={pay.isPending}
            onClick={() => {
              setError(null);
              pay.mutate();
            }}
          >
            {pay.isPending ? t("paying") : t("pay", { amount: formatInr(plan.pricePaise) })}
          </Button>
        )}
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-4" /> {tPricing("secure")}
        </p>
      </CardContent>

      <Dialog open={!!mockOrder} onOpenChange={(o) => !o && setMockOrder(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("mockTitle")}</DialogTitle>
            <DialogDescription>{t("mockBody")}</DialogDescription>
          </DialogHeader>
          <p className="text-2xl font-semibold">
            {mockOrder ? formatInr(mockOrder.amountPaise) : null}
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={mockPay.isPending}
              onClick={() => mockPay.mutate("failed")}
            >
              {t("mockFail")}
            </Button>
            <Button disabled={mockPay.isPending} onClick={() => mockPay.mutate("captured")}>
              {t("mockSucceed")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

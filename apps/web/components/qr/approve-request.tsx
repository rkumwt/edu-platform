"use client";

import type { QrLoginRequestDto } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import { Skeleton } from "@repo/ui/components/skeleton";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, Monitor, ShieldAlert, XCircle } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { useErrorMessage } from "@/lib/use-error-message";

/** Phone half of QR login: show who's asking, then approve or deny. */
export function ApproveRequest({ id }: { id: string }) {
  const t = useTranslations("QrApprove");
  const format = useFormatter();
  const toMessage = useErrorMessage();
  const request = useQuery({
    queryKey: ["qr-request", id],
    queryFn: () => api<QrLoginRequestDto>(`/auth/qr/${id}`),
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  });
  const decide = useMutation({
    mutationFn: (action: "approve" | "reject") =>
      api(`/auth/qr/${id}/${action}`, { method: "POST" }).then(() => action),
  });

  if (request.isPending) return <Skeleton className="h-48" />;

  if (request.isError) {
    const gone =
      request.error instanceof ApiRequestError && [404, 409, 410].includes(request.error.status);
    return (
      <Result
        icon={<XCircle className="size-10 text-destructive" aria-hidden />}
        title={gone ? t("expiredTitle") : t("errorTitle")}
        body={gone ? t("expiredBody") : toMessage(request.error)}
      />
    );
  }

  if (decide.isSuccess) {
    return decide.data === "approve" ? (
      <Result
        icon={<CheckCircle2 className="size-10 text-emerald-600" aria-hidden />}
        title={t("approvedTitle")}
        body={t("approvedBody", { device: `${request.data.browser} · ${request.data.os}` })}
      />
    ) : (
      <Result
        icon={<XCircle className="size-10 text-muted-foreground" aria-hidden />}
        title={t("rejectedTitle")}
        body={t("rejectedBody")}
      />
    );
  }

  const r = request.data;
  return (
    <div className="grid gap-5">
      <div className="flex items-center gap-3 rounded-lg border p-4">
        <Monitor className="size-8 shrink-0 text-muted-foreground" aria-hidden />
        <dl className="grid gap-0.5 text-sm">
          <dt className="sr-only">{t("device")}</dt>
          <dd className="font-medium">
            {r.browser} · {r.os}
          </dd>
          <dt className="sr-only">{t("ip")}</dt>
          <dd className="text-muted-foreground">{t("fromIp", { ip: r.ip ?? "—" })}</dd>
          <dt className="sr-only">{t("time")}</dt>
          <dd className="text-muted-foreground">
            {format.dateTime(new Date(r.requestedAt), { timeStyle: "short" })}
          </dd>
        </dl>
      </div>
      <div className="flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
        <ShieldAlert className="size-5 shrink-0" aria-hidden />
        <p>{t("warning")}</p>
      </div>
      {decide.isError ? (
        <p className="text-sm text-destructive" role="alert">
          {decide.error instanceof ApiRequestError && [409, 410].includes(decide.error.status)
            ? t("expiredBody")
            : toMessage(decide.error)}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <Button
          variant="outline"
          disabled={decide.isPending}
          onClick={() => decide.mutate("reject")}
        >
          {t("reject")}
        </Button>
        <Button disabled={decide.isPending} onClick={() => decide.mutate("approve")}>
          {t("approve")}
        </Button>
      </div>
    </div>
  );
}

function Result({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  const t = useTranslations("QrApprove");
  return (
    <div className="grid justify-items-center gap-3 text-center">
      {icon}
      <p className="text-lg font-semibold">{title}</p>
      <p className="text-sm text-muted-foreground">{body}</p>
      <Button variant="outline" asChild>
        <Link href="/dashboard">{t("toDashboard")}</Link>
      </Button>
    </div>
  );
}

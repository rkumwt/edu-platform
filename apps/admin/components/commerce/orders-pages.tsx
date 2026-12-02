"use client";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { Input } from "@repo/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { toast } from "@repo/ui/components/sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ErrorBox } from "@/components/auth/field";
import { Pager } from "@/components/content/shared";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { api, apiPage, errorMessage } from "@/lib/api";
import { PUBLIC_API_URL } from "@/lib/config";
import { fmt, formatInr } from "./money";

interface OrderRow {
  id: string;
  status: "created" | "paid" | "failed" | "refunded";
  amountPaise: number;
  receiptNo: string | null;
  gateway: string;
  createdAt: string;
  paidAt: string | null;
  plan: { name: string };
  user: { email: string; publicId: string };
}

export const StatusPill = ({ status }: { status: string }) => (
  <Badge
    variant={
      status === "paid" || status === "processed" || status === "captured"
        ? "default"
        : status === "refunded" || status === "pending"
          ? "secondary"
          : "outline"
    }
  >
    {status}
  </Badge>
);

export function OrdersList() {
  const can = useCan("orders.read");
  const [status, setStatus] = useState("any");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const params = new URLSearchParams({ page: String(page) });
  if (status !== "any") params.set("status", status);
  if (q) params.set("q", q);
  const list = useQuery({
    queryKey: ["admin-orders", params.toString()],
    queryFn: () => apiPage<OrderRow>(`/admin/commerce/orders?${params}`),
    enabled: can,
    placeholderData: keepPreviousData,
  });
  if (!can) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Orders"
        description="Search by email, student ID (RPX-…), receipt number, or gateway order/payment id."
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          className="w-72"
          placeholder="Search…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          aria-label="Search orders"
        />
        <Select
          value={status}
          onValueChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-40" aria-label="Status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="any">Paid, failed & refunded</SelectItem>
            <SelectItem value="paid">Paid</SelectItem>
            <SelectItem value="failed">Failed</SelectItem>
            <SelectItem value="refunded">Refunded</SelectItem>
            <SelectItem value="created">Abandoned (created)</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Student</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(list.data?.data ?? []).map((o) => (
              <TableRow key={o.id}>
                <TableCell className="text-sm">
                  <Link href={`/orders/${o.id}`} className="hover:underline">
                    {fmt(o.createdAt)}
                  </Link>
                  {o.receiptNo ? (
                    <p className="font-mono text-xs text-muted-foreground">{o.receiptNo}</p>
                  ) : null}
                </TableCell>
                <TableCell className="text-sm">
                  {o.user.email}
                  <p className="font-mono text-xs text-muted-foreground">{o.user.publicId}</p>
                </TableCell>
                <TableCell className="text-sm">{o.plan.name}</TableCell>
                <TableCell>{formatInr(o.amountPaise)}</TableCell>
                <TableCell>
                  <StatusPill status={o.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {list.data ? (
        <Pager
          page={list.data.meta.page}
          totalPages={list.data.meta.totalPages}
          total={list.data.meta.total}
          onPage={setPage}
        />
      ) : null}
    </>
  );
}

interface OrderDetail extends OrderRow {
  basePaise: number;
  discountPaise: number;
  pointsDiscountPaise: number;
  taxPaise: number;
  gatewayOrderId: string | null;
  refundedAt: string | null;
  user: OrderRow["user"] & { id: string; profile: { fullName: string } | null };
  payments: {
    id: string;
    gatewayPaymentId: string;
    status: string;
    method: string | null;
    amountPaise: number;
    createdAt: string;
  }[];
  refunds: {
    id: string;
    status: string;
    amountPaise: number;
    reason: string;
    createdAt: string;
    processedAt: string | null;
  }[];
  subscriptions: { id: string; startsAt: string; endsAt: string; status: string }[];
}

export function OrderDetailView({ id }: { id: string }) {
  const can = useCan("orders.read");
  const canRefund = useCan("refunds.create");
  const qc = useQueryClient();
  const order = useQuery({
    queryKey: ["admin-order", id],
    queryFn: () => api<OrderDetail>(`/admin/commerce/orders/${id}`),
    enabled: can,
    refetchInterval: (q) =>
      q.state.data?.refunds.some((r) => r.status === "pending") ? 2000 : false,
  });
  const refund = useMutation({
    mutationFn: (reason: string) =>
      api("/admin/commerce/refunds", { body: { orderId: id, reason } }),
    onSuccess: () => {
      toast.success("Refund requested");
      void qc.invalidateQueries({ queryKey: ["admin-order", id] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  if (!can) return <NoAccess />;
  if (order.isError) return <ErrorBox message={errorMessage(order.error)} />;
  const o = order.data;
  if (!o) return null;
  const row = (label: React.ReactNode, value: React.ReactNode) => (
    <div className="flex justify-between gap-4 py-1 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  );
  return (
    <>
      <PageHeader
        title={`Order · ${o.plan.name}`}
        description={`${o.user.profile?.fullName ?? o.user.email} · ${o.user.publicId}`}
        actions={
          <div className="flex items-center gap-2">
            <StatusPill status={o.status} />
            {o.receiptNo ? (
              <Button variant="outline" size="sm" asChild>
                <a href={`${PUBLIC_API_URL}/admin/commerce/orders/${o.id}/receipt.pdf`}>
                  <Download /> Receipt
                </a>
              </Button>
            ) : null}
            {o.status === "paid" && canRefund ? (
              <Button
                variant="destructive"
                size="sm"
                disabled={refund.isPending}
                onClick={() => {
                  const reason = prompt(
                    `Refund ${formatInr(o.amountPaise)} in full? Access ends when the refund completes.\n\nReason:`,
                  );
                  if (reason?.trim()) refund.mutate(reason.trim());
                }}
              >
                Refund
              </Button>
            ) : null}
          </div>
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Amounts</CardTitle>
          </CardHeader>
          <CardContent>
            <dl>
              {row("Plan price", formatInr(o.basePaise))}
              {row("Discount", formatInr(o.discountPaise))}
              {row("Points", formatInr(o.pointsDiscountPaise))}
              {row("Tax", formatInr(o.taxPaise))}
              {row(<b>Total</b>, <b>{formatInr(o.amountPaise)}</b>)}
              {row("Receipt", o.receiptNo ?? "—")}
              {row("Gateway", `${o.gateway} · ${o.gatewayOrderId ?? "—"}`)}
              {row("Created", fmt(o.createdAt))}
              {row("Paid", fmt(o.paidAt))}
              {row("Refunded", fmt(o.refundedAt))}
            </dl>
          </CardContent>
        </Card>
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Payments</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              {o.payments.length === 0 ? <p className="text-muted-foreground">None</p> : null}
              {o.payments.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-md border p-2"
                >
                  <span className="font-mono text-xs">{p.gatewayPaymentId}</span>
                  <span className="flex items-center gap-2">
                    {p.method} <StatusPill status={p.status} />
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Refunds & access</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              {o.refunds.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 rounded-md border p-2"
                >
                  <span>
                    {formatInr(r.amountPaise)} · {r.reason}
                  </span>
                  <StatusPill status={r.status} />
                </div>
              ))}
              {o.subscriptions.map((s) => (
                <p key={s.id} className="text-muted-foreground">
                  Access {fmt(s.startsAt)} → {fmt(s.endsAt)} ({s.status})
                </p>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

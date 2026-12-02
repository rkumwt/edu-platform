"use client";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Pager } from "@/components/content/shared";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { apiPage } from "@/lib/api";
import { fmt, formatInr } from "./money";
import { StatusPill } from "./orders-pages";

interface RefundRow {
  id: string;
  orderId: string;
  amountPaise: number;
  status: string;
  reason: string;
  createdAt: string;
  processedAt: string | null;
  order: {
    receiptNo: string | null;
    user: { email: string; publicId: string };
    plan: { name: string };
  };
}

export function RefundsPage() {
  const can = useCan("orders.read");
  const [page, setPage] = useState(1);
  const list = useQuery({
    queryKey: ["admin-refunds", page],
    queryFn: () => apiPage<RefundRow>(`/admin/commerce/refunds?page=${page}`),
    enabled: can,
    placeholderData: keepPreviousData,
  });
  if (!can) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Refunds"
        description="Start a refund from the order's page. Access ends when the gateway confirms it."
      />
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Requested</TableHead>
              <TableHead>Order</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(list.data?.data ?? []).map((r) => (
              <TableRow key={r.id}>
                <TableCell className="text-sm">{fmt(r.createdAt)}</TableCell>
                <TableCell className="text-sm">
                  <Link href={`/orders/${r.orderId}`} className="hover:underline">
                    {r.order.receiptNo ?? r.orderId.slice(0, 8)}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {r.order.user.email} · {r.order.plan.name}
                  </p>
                </TableCell>
                <TableCell>{formatInr(r.amountPaise)}</TableCell>
                <TableCell className="max-w-xs text-sm">{r.reason}</TableCell>
                <TableCell>
                  <StatusPill status={r.status} />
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

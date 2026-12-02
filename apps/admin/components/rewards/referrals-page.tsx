"use client";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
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
import Link from "next/link";
import { useState } from "react";
import { fmt, formatInr } from "@/components/commerce/money";
import { Pager } from "@/components/content/shared";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { api, apiPage, errorMessage } from "@/lib/api";

interface Person {
  email: string;
  publicId: string;
  profile: { fullName: string } | null;
}
interface ReferralRow {
  id: string;
  codeUsed: string;
  status: "pending" | "qualified" | "rewarded" | "rejected";
  flagged: boolean;
  flags: { reasons: string[] };
  rewardPoints: number | null;
  holdUntil: string | null;
  reviewedAt: string | null;
  rejectReason: string | null;
  signupIp: string | null;
  createdAt: string;
  referrer: Person;
  referee: Person;
  qualifiedOrder: { id: string; receiptNo: string | null; amountPaise: number } | null;
}

const FLAG_LABELS: Record<string, string> = {
  similar_email: "Look-alike email",
  same_ip_as_referrer: "Same IP as referrer",
  same_device_as_referrer: "Same device as referrer",
  many_signups_same_ip: "Many signups from this IP",
};

const person = (p: Person) => (
  <>
    {p.profile?.fullName ?? p.email}
    <p className="text-xs text-muted-foreground">
      {p.email} · <span className="font-mono">{p.publicId}</span>
    </p>
  </>
);

export function ReferralsPage() {
  const can = useCan("referrals.approve");
  const qc = useQueryClient();
  const [view, setView] = useState("review");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const params = new URLSearchParams({ page: String(page) });
  if (view === "review") params.set("flagged", "true");
  else if (view !== "all") params.set("status", view);
  if (q) params.set("q", q);
  const list = useQuery({
    queryKey: ["admin-referrals", params.toString()],
    queryFn: () => apiPage<ReferralRow>(`/admin/rewards/referrals?${params}`),
    enabled: can,
    placeholderData: keepPreviousData,
  });
  const decide = useMutation({
    mutationFn: ({ id, kind, note }: { id: string; kind: "approve" | "reject"; note: string }) =>
      api(`/admin/rewards/referrals/${id}/${kind}`, { body: { note } }),
    onSuccess: (_d, v) => {
      toast.success(v.kind === "approve" ? "Approved" : "Rejected");
      void qc.invalidateQueries({ queryKey: ["admin-referrals"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  const ask = (id: string, kind: "approve" | "reject") => {
    const note = prompt(
      kind === "approve" ? "Why is this referral genuine?" : "Reason for rejecting?",
    );
    if (note && note.trim().length >= 3) decide.mutate({ id, kind, note: note.trim() });
  };

  if (!can) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Referrals"
        description="Rewards are paid when the referee's first order is past the refund window. Flagged referrals wait for approval."
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Select
          value={view}
          onValueChange={(v) => {
            setView(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-48" aria-label="Show">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="review">Flagged</SelectItem>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="pending">Signed up (pending)</SelectItem>
            <SelectItem value="qualified">Qualified (on hold)</SelectItem>
            <SelectItem value="rewarded">Rewarded</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
          </SelectContent>
        </Select>
        <Input
          className="w-72"
          placeholder="Email, RPX id or code…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          aria-label="Search referrals"
        />
      </div>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Referrer</TableHead>
              <TableHead>Referee</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Flags</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(list.data?.data ?? []).map((r) => (
              <TableRow key={r.id}>
                <TableCell className="text-sm">{person(r.referrer)}</TableCell>
                <TableCell className="text-sm">
                  {person(r.referee)}
                  <p className="text-xs text-muted-foreground">
                    Joined {fmt(r.createdAt)} · code <span className="font-mono">{r.codeUsed}</span>
                  </p>
                </TableCell>
                <TableCell className="text-sm">
                  <Badge
                    variant={
                      r.status === "rewarded"
                        ? "default"
                        : r.status === "rejected"
                          ? "outline"
                          : "secondary"
                    }
                  >
                    {r.status}
                  </Badge>
                  {r.qualifiedOrder ? (
                    <p className="text-xs text-muted-foreground">
                      <Link className="hover:underline" href={`/orders/${r.qualifiedOrder.id}`}>
                        {r.qualifiedOrder.receiptNo ?? "order"}
                      </Link>{" "}
                      · {formatInr(r.qualifiedOrder.amountPaise)}
                    </p>
                  ) : null}
                  {r.status === "qualified" && r.holdUntil ? (
                    <p className="text-xs text-muted-foreground">
                      {r.rewardPoints} pts after {fmt(r.holdUntil)}
                    </p>
                  ) : null}
                  {r.rejectReason ? (
                    <p className="text-xs text-muted-foreground">{r.rejectReason}</p>
                  ) : null}
                </TableCell>
                <TableCell className="text-xs">
                  {r.flags.reasons.map((f) => (
                    <Badge key={f} variant="destructive" className="mb-1 mr-1">
                      {FLAG_LABELS[f] ?? f}
                    </Badge>
                  ))}
                  {r.flagged && r.reviewedAt ? (
                    <p className="text-muted-foreground">Approved {fmt(r.reviewedAt)}</p>
                  ) : null}
                  {r.signupIp ? (
                    <p className="font-mono text-muted-foreground">{r.signupIp}</p>
                  ) : null}
                </TableCell>
                <TableCell className="space-x-1 text-right">
                  {r.status === "pending" || r.status === "qualified" ? (
                    <>
                      {r.flagged && !r.reviewedAt ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={decide.isPending}
                          onClick={() => ask(r.id, "approve")}
                        >
                          Approve
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={decide.isPending}
                        onClick={() => ask(r.id, "reject")}
                      >
                        Reject
                      </Button>
                    </>
                  ) : null}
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

"use client";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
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
import { Plus } from "lucide-react";
import { useState } from "react";
import { ErrorBox, Field } from "@/components/auth/field";
import { Pager } from "@/components/content/shared";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { api, apiPage, errorMessage } from "@/lib/api";
import { fmt } from "./money";

interface SubRow {
  id: string;
  startsAt: string;
  endsAt: string;
  status: "active" | "revoked";
  active: boolean;
  source: "purchase" | "manual";
  note: string | null;
  plan: { name: string };
  exam: { name: string } | null;
  user: { email: string; publicId: string };
}

export function SubscriptionsPage() {
  const can = useCan("orders.read");
  const canEdit = useCan("plans.manage");
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [granting, setGranting] = useState(false);
  const [grant, setGrant] = useState({ user: "", planId: "", durationDays: "", note: "" });
  const params = new URLSearchParams({ page: String(page) });
  if (q) params.set("q", q);
  const list = useQuery({
    queryKey: ["admin-subs", params.toString()],
    queryFn: () => apiPage<SubRow>(`/admin/commerce/subscriptions?${params}`),
    enabled: can,
    placeholderData: keepPreviousData,
  });
  const plans = useQuery({
    queryKey: ["admin-plans"],
    queryFn: () => api<{ id: string; name: string }[]>("/admin/commerce/plans"),
    enabled: canEdit,
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: ["admin-subs"] });

  const doGrant = useMutation({
    mutationFn: () =>
      api("/admin/commerce/subscriptions", {
        body: {
          ...grant,
          durationDays: grant.durationDays ? Number(grant.durationDays) : undefined,
        },
      }),
    onSuccess: () => {
      setGranting(false);
      setGrant({ user: "", planId: "", durationDays: "", note: "" });
      toast.success("Access granted");
      refresh();
    },
  });
  const act = useMutation({
    mutationFn: ({ id, kind, body }: { id: string; kind: "extend" | "revoke"; body: object }) =>
      api(`/admin/commerce/subscriptions/${id}/${kind}`, { body }),
    onSuccess: () => {
      toast.success("Updated");
      refresh();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (!can) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Subscriptions"
        description="Purchased and manually granted access."
        actions={
          canEdit ? (
            <Button onClick={() => setGranting(true)}>
              <Plus /> Grant access
            </Button>
          ) : null
        }
      />
      <Input
        className="mb-4 w-72"
        placeholder="Student email or RPX id…"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setPage(1);
        }}
        aria-label="Search subscriptions"
      />
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Period</TableHead>
              <TableHead>Status</TableHead>
              {canEdit ? <TableHead className="text-right">Actions</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {(list.data?.data ?? []).map((s) => (
              <TableRow key={s.id}>
                <TableCell className="text-sm">
                  {s.user.email}
                  <p className="font-mono text-xs text-muted-foreground">{s.user.publicId}</p>
                </TableCell>
                <TableCell className="text-sm">
                  {s.plan.name}{" "}
                  {s.source === "manual" ? <Badge variant="outline">manual</Badge> : null}
                  {s.note ? <p className="text-xs text-muted-foreground">{s.note}</p> : null}
                </TableCell>
                <TableCell className="text-sm">
                  {fmt(s.startsAt)} → {fmt(s.endsAt)}
                </TableCell>
                <TableCell>
                  {s.active ? (
                    <Badge>active</Badge>
                  ) : (
                    <Badge variant="outline">{s.status === "revoked" ? "revoked" : "ended"}</Badge>
                  )}
                </TableCell>
                {canEdit ? (
                  <TableCell className="space-x-1 text-right">
                    {s.status === "active" ? (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const days = prompt("Extend by how many days?");
                            const note = days ? prompt("Reason") : null;
                            if (days && note)
                              act.mutate({
                                id: s.id,
                                kind: "extend",
                                body: { days: Number(days), note },
                              });
                          }}
                        >
                          Extend
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            const note = prompt("Reason for revoking access?");
                            if (note) act.mutate({ id: s.id, kind: "revoke", body: { note } });
                          }}
                        >
                          Revoke
                        </Button>
                      </>
                    ) : null}
                  </TableCell>
                ) : null}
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

      <Dialog open={granting} onOpenChange={setGranting}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Grant access</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              doGrant.mutate();
            }}
          >
            <ErrorBox message={doGrant.isError ? errorMessage(doGrant.error) : null} />
            <Field id="g-user" label="Student email or RPX id">
              <Input
                id="g-user"
                value={grant.user}
                onChange={(e) => setGrant({ ...grant, user: e.target.value })}
              />
            </Field>
            <Field id="g-plan" label="Plan">
              <Select
                value={grant.planId}
                onValueChange={(planId) => setGrant({ ...grant, planId })}
              >
                <SelectTrigger id="g-plan" className="w-full">
                  <SelectValue placeholder="Choose" />
                </SelectTrigger>
                <SelectContent>
                  {(plans.data ?? []).map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field id="g-days" label="Days (optional)" hint="Defaults to the plan's duration">
              <Input
                id="g-days"
                type="number"
                min={1}
                value={grant.durationDays}
                onChange={(e) => setGrant({ ...grant, durationDays: e.target.value })}
              />
            </Field>
            <Field id="g-note" label="Reason (kept in the record)">
              <Input
                id="g-note"
                value={grant.note}
                onChange={(e) => setGrant({ ...grant, note: e.target.value })}
              />
            </Field>
            <DialogFooter>
              <Button
                type="submit"
                disabled={
                  doGrant.isPending || !grant.user || !grant.planId || grant.note.length < 3
                }
              >
                Grant
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

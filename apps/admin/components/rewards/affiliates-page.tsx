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
import { toast } from "@repo/ui/components/sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { Textarea } from "@repo/ui/components/textarea";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { ErrorBox, Field } from "@/components/auth/field";
import { formatInr } from "@/components/commerce/money";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { api, errorMessage } from "@/lib/api";
import { WEB_URL } from "@/lib/config";

interface AffiliateRow {
  id: string;
  name: string;
  code: string;
  refereeDiscountPercent: number;
  isActive: boolean;
  note: string | null;
  signups: number;
  paidOrders: number;
  revenuePaise: number;
}
interface Draft {
  id?: string;
  name: string;
  code: string;
  refereeDiscountPercent: number;
  isActive: boolean;
  note: string;
}
const blank: Draft = { name: "", code: "", refereeDiscountPercent: 10, isActive: true, note: "" };

export function AffiliatesPage() {
  const can = useCan("affiliates.manage");
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ["admin-affiliates"],
    queryFn: () => api<AffiliateRow[]>("/admin/rewards/affiliates"),
    enabled: can,
  });
  const [draft, setDraft] = useState<Draft | null>(null);
  const save = useMutation({
    mutationFn: (d: Draft) => {
      const body = {
        name: d.name,
        refereeDiscountPercent: d.refereeDiscountPercent,
        isActive: d.isActive,
        note: d.note || null,
      };
      return d.id
        ? api(`/admin/rewards/affiliates/${d.id}`, { method: "PATCH", body })
        : api("/admin/rewards/affiliates", { body: { ...body, code: d.code } });
    },
    onSuccess: () => {
      setDraft(null);
      toast.success("Affiliate saved");
      void qc.invalidateQueries({ queryKey: ["admin-affiliates"] });
    },
  });

  if (!can) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Affiliates"
        description="Promo codes for creators and coaching centres. New students who sign up with a code get its discount on their first plan. No commission or payouts."
        actions={
          <Button onClick={() => setDraft(blank)}>
            <Plus /> New affiliate
          </Button>
        }
      />
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Affiliate</TableHead>
              <TableHead>Code</TableHead>
              <TableHead>Discount</TableHead>
              <TableHead>Signups</TableHead>
              <TableHead>Paid orders</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(list.data ?? []).map((a) => (
              <TableRow
                key={a.id}
                className="cursor-pointer"
                onClick={() =>
                  setDraft({
                    id: a.id,
                    name: a.name,
                    code: a.code,
                    refereeDiscountPercent: a.refereeDiscountPercent,
                    isActive: a.isActive,
                    note: a.note ?? "",
                  })
                }
              >
                <TableCell>
                  <p className="font-medium">{a.name}</p>
                  {a.note ? <p className="text-xs text-muted-foreground">{a.note}</p> : null}
                </TableCell>
                <TableCell>
                  <p className="font-mono">{a.code}</p>
                  <p className="text-xs text-muted-foreground">{`${WEB_URL}/r/${a.code}`}</p>
                </TableCell>
                <TableCell>{a.refereeDiscountPercent}%</TableCell>
                <TableCell>{a.signups}</TableCell>
                <TableCell>
                  {a.paidOrders}
                  <p className="text-xs text-muted-foreground">{formatInr(a.revenuePaise)}</p>
                </TableCell>
                <TableCell>
                  {a.isActive ? <Badge>active</Badge> : <Badge variant="outline">off</Badge>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit affiliate" : "New affiliate"}</DialogTitle>
          </DialogHeader>
          {draft ? (
            <form
              className="grid gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate(draft);
              }}
            >
              <ErrorBox message={save.isError ? errorMessage(save.error) : null} />
              <Field id="a-name" label="Name">
                <Input
                  id="a-name"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </Field>
              <Field
                id="a-code"
                label="Code"
                hint={draft.id ? "Codes can't be changed" : "4–16 letters and numbers"}
              >
                <Input
                  id="a-code"
                  className="font-mono uppercase"
                  disabled={!!draft.id}
                  value={draft.code}
                  onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })}
                />
              </Field>
              <Field id="a-discount" label="First-plan discount (%)">
                <Input
                  id="a-discount"
                  type="number"
                  min={0}
                  max={90}
                  value={draft.refereeDiscountPercent}
                  onChange={(e) =>
                    setDraft({ ...draft, refereeDiscountPercent: Number(e.target.value) })
                  }
                />
              </Field>
              <Field id="a-note" label="Note (internal)">
                <Textarea
                  id="a-note"
                  rows={2}
                  value={draft.note}
                  onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={draft.isActive}
                  onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                />{" "}
                Active
              </label>
              <DialogFooter>
                <Button type="submit" disabled={save.isPending}>
                  Save affiliate
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

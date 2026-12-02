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
import { Textarea } from "@repo/ui/components/textarea";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { ErrorBox, Field } from "@/components/auth/field";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { useExams } from "@/hooks/use-lookups";
import { api, errorMessage } from "@/lib/api";
import { formatInr, toPaise, toRupees } from "./money";

interface PlanRow {
  id: string;
  slug: string;
  name: string;
  nameHi: string;
  description: string | null;
  features: string[];
  pricePaise: number;
  durationDays: number;
  isActive: boolean;
  sortOrder: number;
  paidOrders: number;
  exam: { id: string; name: string } | null;
}

interface Draft {
  id?: string;
  examId: string;
  name: string;
  nameHi: string;
  slug: string;
  description: string;
  features: string;
  price: string;
  durationDays: number;
  isActive: boolean;
  sortOrder: number;
}

const blank: Draft = {
  examId: "all",
  name: "",
  nameHi: "",
  slug: "",
  description: "",
  features: "",
  price: "",
  durationDays: 180,
  isActive: true,
  sortOrder: 0,
};

export function PlansPage() {
  const can = useCan("plans.manage");
  const qc = useQueryClient();
  const { data: exams = [] } = useExams();
  const plans = useQuery({
    queryKey: ["admin-plans"],
    queryFn: () => api<PlanRow[]>("/admin/commerce/plans"),
    enabled: can,
  });
  const [draft, setDraft] = useState<Draft | null>(null);

  const save = useMutation({
    mutationFn: (d: Draft) => {
      const body = {
        name: d.name,
        nameHi: d.nameHi,
        slug: d.slug,
        description: d.description || null,
        features: d.features
          .split("\n")
          .map((f) => f.trim())
          .filter(Boolean),
        pricePaise: toPaise(d.price),
        durationDays: d.durationDays,
        isActive: d.isActive,
        sortOrder: d.sortOrder,
      };
      return d.id
        ? api(`/admin/commerce/plans/${d.id}`, { method: "PATCH", body })
        : api("/admin/commerce/plans", {
            body: { ...body, examId: d.examId === "all" ? null : d.examId },
          });
    },
    onSuccess: () => {
      setDraft(null);
      void qc.invalidateQueries({ queryKey: ["admin-plans"] });
      toast.success("Plan saved");
    },
  });

  if (!can) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Plans"
        description="Prices are copied onto each order, so changing a price never affects past orders."
        actions={
          <Button onClick={() => setDraft(blank)}>
            <Plus /> New plan
          </Button>
        }
      />
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Plan</TableHead>
              <TableHead>Exam</TableHead>
              <TableHead>Price</TableHead>
              <TableHead>Duration</TableHead>
              <TableHead>Sold</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(plans.data ?? []).map((p) => (
              <TableRow
                key={p.id}
                className="cursor-pointer"
                onClick={() =>
                  setDraft({
                    id: p.id,
                    examId: p.exam?.id ?? "all",
                    name: p.name,
                    nameHi: p.nameHi,
                    slug: p.slug,
                    description: p.description ?? "",
                    features: p.features.join("\n"),
                    price: toRupees(p.pricePaise),
                    durationDays: p.durationDays,
                    isActive: p.isActive,
                    sortOrder: p.sortOrder,
                  })
                }
              >
                <TableCell>
                  <p className="font-medium">{p.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">{p.slug}</p>
                </TableCell>
                <TableCell className="text-sm">{p.exam?.name ?? "All exams"}</TableCell>
                <TableCell>{formatInr(p.pricePaise)}</TableCell>
                <TableCell className="text-sm">{p.durationDays} days</TableCell>
                <TableCell>{p.paidOrders}</TableCell>
                <TableCell>
                  {p.isActive ? <Badge>active</Badge> : <Badge variant="outline">hidden</Badge>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit plan" : "New plan"}</DialogTitle>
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
              {!draft.id ? (
                <Field id="p-exam" label="Exam">
                  <Select
                    value={draft.examId}
                    onValueChange={(examId) => setDraft({ ...draft, examId })}
                  >
                    <SelectTrigger id="p-exam" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All exams</SelectItem>
                      {exams.map((e) => (
                        <SelectItem key={e.id} value={e.id}>
                          {e.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              ) : null}
              <div className="grid grid-cols-2 gap-3">
                <Field id="p-name" label="Name (English)">
                  <Input
                    id="p-name"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  />
                </Field>
                <Field id="p-name-hi" label="Name (Hindi)">
                  <Input
                    id="p-name-hi"
                    value={draft.nameHi}
                    onChange={(e) => setDraft({ ...draft, nameHi: e.target.value })}
                  />
                </Field>
              </div>
              <Field id="p-slug" label="Slug" hint="Used in the plan's URL">
                <Input
                  id="p-slug"
                  className="font-mono"
                  value={draft.slug}
                  onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                />
              </Field>
              <div className="grid grid-cols-3 gap-3">
                <Field id="p-price" label="Price (₹)">
                  <Input
                    id="p-price"
                    type="number"
                    min={1}
                    step="0.01"
                    value={draft.price}
                    onChange={(e) => setDraft({ ...draft, price: e.target.value })}
                  />
                </Field>
                <Field id="p-days" label="Days">
                  <Input
                    id="p-days"
                    type="number"
                    min={1}
                    value={draft.durationDays}
                    onChange={(e) => setDraft({ ...draft, durationDays: Number(e.target.value) })}
                  />
                </Field>
                <Field id="p-order" label="Order">
                  <Input
                    id="p-order"
                    type="number"
                    min={0}
                    value={draft.sortOrder}
                    onChange={(e) => setDraft({ ...draft, sortOrder: Number(e.target.value) })}
                  />
                </Field>
              </div>
              <Field id="p-desc" label="Description">
                <Textarea
                  id="p-desc"
                  rows={2}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                />
              </Field>
              <Field id="p-features" label="Features (one per line)">
                <Textarea
                  id="p-features"
                  rows={3}
                  value={draft.features}
                  onChange={(e) => setDraft({ ...draft, features: e.target.value })}
                />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={draft.isActive}
                  onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                />{" "}
                Show on the pricing page
              </label>
              <DialogFooter>
                <Button type="submit" disabled={save.isPending}>
                  Save plan
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

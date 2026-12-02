"use client";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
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
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ErrorBox, Field } from "@/components/auth/field";
import { fmt } from "@/components/commerce/money";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { api, errorMessage } from "@/lib/api";

interface Lookup {
  user: { id: string; email: string; publicId: string; profile: { fullName: string } | null };
  summary: { balance: number; expiringSoon: { points: number; expiresAt: string }[] };
  history: {
    data: {
      id: string;
      points: number;
      type: string;
      source: string;
      note: string | null;
      expiresAt: string | null;
      createdAt: string;
    }[];
    total: number;
  };
}

export function PointsPage() {
  const can = useCan("points.adjust");
  const qc = useQueryClient();
  const [term, setTerm] = useState("");
  const [user, setUser] = useState<string | null>(null);
  const [adj, setAdj] = useState({ points: "", note: "" });
  const lookup = useQuery({
    queryKey: ["admin-points", user],
    queryFn: () =>
      api<Lookup>(`/admin/rewards/points?user=${encodeURIComponent(user!)}&pageSize=50`),
    enabled: can && !!user,
    retry: false,
  });
  const adjust = useMutation({
    mutationFn: () =>
      api<{ balance: number }>("/admin/rewards/points/adjust", {
        body: { user: user!, points: Number(adj.points), note: adj.note },
      }),
    onSuccess: (r) => {
      toast.success(`Done. New balance: ${r.balance}`);
      setAdj({ points: "", note: "" });
      void qc.invalidateQueries({ queryKey: ["admin-points", user] });
    },
  });

  if (!can) return <NoAccess />;
  const l = lookup.data;
  return (
    <>
      <PageHeader
        title="Points"
        description="Look up a student's points and adjust them. Every adjustment needs a reason and is recorded in the activity log."
      />
      <form
        className="mb-6 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (term.trim()) setUser(term.trim());
        }}
      >
        <Input
          className="w-80"
          placeholder="Student email or RPX id"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          aria-label="Student"
        />
        <Button type="submit" variant="outline">
          Look up
        </Button>
      </form>
      {lookup.isError ? <ErrorBox message={errorMessage(lookup.error)} /> : null}
      {l ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
          <div className="grid content-start gap-6">
            <Card>
              <CardHeader>
                <CardDescription>
                  {l.user.profile?.fullName ?? l.user.email} ·{" "}
                  <span className="font-mono">{l.user.publicId}</span>
                </CardDescription>
                <CardTitle className="text-3xl" data-testid="admin-points-balance">
                  {l.summary.balance} points
                </CardTitle>
                {l.summary.expiringSoon.map((e) => (
                  <CardDescription key={e.expiresAt}>
                    {e.points} expire {fmt(e.expiresAt)}
                  </CardDescription>
                ))}
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Adjust</CardTitle>
                <CardDescription>
                  Positive adds points; negative removes them (never below zero).
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  className="grid gap-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    adjust.mutate();
                  }}
                >
                  <ErrorBox message={adjust.isError ? errorMessage(adjust.error) : null} />
                  <Field id="adj-points" label="Points (+/−)">
                    <Input
                      id="adj-points"
                      type="number"
                      value={adj.points}
                      onChange={(e) => setAdj({ ...adj, points: e.target.value })}
                    />
                  </Field>
                  <Field id="adj-note" label="Reason">
                    <Input
                      id="adj-note"
                      value={adj.note}
                      onChange={(e) => setAdj({ ...adj, note: e.target.value })}
                    />
                  </Field>
                  <Button
                    type="submit"
                    disabled={adjust.isPending || !Number(adj.points) || adj.note.trim().length < 3}
                  >
                    Apply adjustment
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Note</TableHead>
                  <TableHead className="text-right">Points</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {l.history.data.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="text-sm">{fmt(t.createdAt)}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{t.type}</Badge>{" "}
                      <span className="text-xs text-muted-foreground">{t.source}</span>
                    </TableCell>
                    <TableCell className="max-w-xs text-sm">
                      {t.note}
                      {t.points > 0 && t.expiresAt ? (
                        <p className="text-xs text-muted-foreground">expires {fmt(t.expiresAt)}</p>
                      ) : null}
                    </TableCell>
                    <TableCell
                      className={`text-right font-medium ${t.points > 0 ? "text-green-700" : ""}`}
                    >
                      {t.points > 0 ? `+${t.points}` : t.points}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      ) : null}
    </>
  );
}

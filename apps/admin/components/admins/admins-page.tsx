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
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useAdminMe, useCan } from "@/hooks/use-admin";
import { useRoles } from "@/hooks/use-lookups";
import { api, errorMessage } from "@/lib/api";
import { ExamPicker } from "./exam-picker";
import { InviteDialog } from "./invite-dialog";

interface AdminRow {
  userId: string;
  email: string;
  fullName: string;
  role: { id: string; name: string };
  status: "invited" | "active" | "deactivated";
  twoFactorEnabled: boolean;
  exams: { id: string; name: string }[];
  lastLoginAt: string | null;
}
interface InviteRow {
  id: string;
  email: string;
  role: { name: string };
  expiresAt: string;
}

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—";

export function AdminsPage() {
  const can = useCan("admins.manage");
  const { data: me } = useAdminMe();
  const qc = useQueryClient();
  const admins = useQuery({
    queryKey: ["admins"],
    queryFn: () => api<AdminRow[]>("/admin/admins"),
    enabled: can,
  });
  const invites = useQuery({
    queryKey: ["admin-invites"],
    queryFn: () => api<InviteRow[]>("/admin/admins/invites"),
    enabled: can,
  });
  const { data: roles = [] } = useRoles(can);
  const [scopeFor, setScopeFor] = useState<AdminRow | null>(null);
  const [scopeIds, setScopeIds] = useState<string[]>([]);

  const act = useMutation({
    mutationFn: ({
      path,
      method,
      body,
    }: {
      path: string;
      method: "POST" | "PATCH" | "PUT" | "DELETE";
      body?: unknown;
    }) => api(path, { method, body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admins"] });
      void qc.invalidateQueries({ queryKey: ["admin-invites"] });
      toast.success("Saved");
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (!can) return <NoAccess />;

  return (
    <>
      <PageHeader
        title="Admins"
        description="Invite teammates, set their role and exam access."
        actions={<InviteDialog />}
      />
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Admin</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Exams</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Last sign-in</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(admins.data ?? []).map((a) => {
              const self = a.userId === me?.userId;
              return (
                <TableRow key={a.userId}>
                  <TableCell>
                    <p className="font-medium">
                      {a.fullName} {self ? <Badge variant="outline">you</Badge> : null}
                    </p>
                    <p className="text-xs text-muted-foreground">{a.email}</p>
                  </TableCell>
                  <TableCell>
                    <Select
                      value={a.role.id}
                      disabled={self || act.isPending}
                      onValueChange={(roleId) =>
                        act.mutate({
                          path: `/admin/admins/${a.userId}/role`,
                          method: "PATCH",
                          body: { roleId },
                        })
                      }
                    >
                      <SelectTrigger className="w-44" aria-label={`Role for ${a.fullName}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {roles.map((r) => (
                          <SelectItem key={r.id} value={r.id}>
                            {r.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell className="text-sm">
                    {a.exams.length ? a.exams.map((e) => e.name).join(", ") : "All"}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        a.status === "active"
                          ? "secondary"
                          : a.status === "invited"
                            ? "outline"
                            : "destructive"
                      }
                    >
                      {a.status}
                    </Badge>
                    {!a.twoFactorEnabled && a.status !== "deactivated" ? (
                      <p className="text-xs text-muted-foreground">2FA pending</p>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-sm">{fmt(a.lastLoginAt)}</TableCell>
                  <TableCell className="space-x-1 text-right">
                    {!self ? (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setScopeFor(a);
                            setScopeIds(a.exams.map((e) => e.id));
                          }}
                        >
                          Exams
                        </Button>
                        {a.status === "deactivated" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              act.mutate({
                                path: `/admin/admins/${a.userId}/reactivate`,
                                method: "POST",
                              })
                            }
                          >
                            Reactivate
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => {
                              if (
                                confirm(
                                  `Deactivate ${a.fullName}? They'll be signed out immediately.`,
                                )
                              ) {
                                act.mutate({
                                  path: `/admin/admins/${a.userId}/deactivate`,
                                  method: "POST",
                                });
                              }
                            }}
                          >
                            Deactivate
                          </Button>
                        )}
                      </>
                    ) : null}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {invites.data?.length ? (
        <section className="mt-8">
          <h2 className="mb-2 text-lg font-semibold">Pending invitations</h2>
          <ul className="divide-y rounded-md border">
            {invites.data.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                <span>
                  <b>{i.email}</b> · {i.role.name} · expires {fmt(i.expiresAt)}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    act.mutate({ path: `/admin/admins/invites/${i.id}`, method: "DELETE" })
                  }
                >
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Dialog open={!!scopeFor} onOpenChange={(o) => !o && setScopeFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Exam access for {scopeFor?.fullName}</DialogTitle>
          </DialogHeader>
          <ExamPicker value={scopeIds} onChange={setScopeIds} />
          <DialogFooter>
            <Button
              onClick={() => {
                if (scopeFor)
                  act.mutate({
                    path: `/admin/admins/${scopeFor.userId}/exam-scopes`,
                    method: "PUT",
                    body: { examIds: scopeIds },
                  });
                setScopeFor(null);
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

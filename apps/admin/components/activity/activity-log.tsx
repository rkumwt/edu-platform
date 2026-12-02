"use client";

import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { apiPage } from "@/lib/api";

interface Entry {
  id: string;
  admin: { id: string; email: string; fullName: string | null } | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  before: unknown;
  after: unknown;
  ip: string | null;
  createdAt: string;
}

export function ActivityLog() {
  const can = useCan("audit.read");
  const [filters, setFilters] = useState({ action: "", entityType: "", from: "", to: "" });
  const [applied, setApplied] = useState(filters);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);

  const params = new URLSearchParams({ page: String(page), pageSize: "50" });
  if (applied.action) params.set("action", applied.action);
  if (applied.entityType) params.set("entityType", applied.entityType);
  if (applied.from) params.set("from", new Date(applied.from).toISOString());
  if (applied.to) params.set("to", new Date(`${applied.to}T23:59:59`).toISOString());
  const log = useQuery({
    queryKey: ["audit", params.toString()],
    queryFn: () => apiPage<Entry>(`/admin/audit-logs?${params}`),
    enabled: can,
    placeholderData: keepPreviousData,
  });

  if (!can) return <NoAccess />;
  const meta = log.data?.meta;

  return (
    <>
      <PageHeader
        title="Activity log"
        description="Every admin write action and sign-in, newest first."
      />
      <form
        className="mb-4 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setApplied(filters);
          setPage(1);
        }}
      >
        <Input
          aria-label="Action starts with"
          placeholder="Action (e.g. admin., user.block)"
          className="w-56"
          value={filters.action}
          onChange={(e) => setFilters({ ...filters, action: e.target.value })}
        />
        <Input
          aria-label="Entity type"
          placeholder="Entity type (user, role…)"
          className="w-44"
          value={filters.entityType}
          onChange={(e) => setFilters({ ...filters, entityType: e.target.value })}
        />
        <Input
          aria-label="From date"
          type="date"
          className="w-40"
          value={filters.from}
          onChange={(e) => setFilters({ ...filters, from: e.target.value })}
        />
        <Input
          aria-label="To date"
          type="date"
          className="w-40"
          value={filters.to}
          onChange={(e) => setFilters({ ...filters, to: e.target.value })}
        />
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Admin</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Entity</TableHead>
              <TableHead>IP</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(log.data?.data ?? []).flatMap((e) => [
              <TableRow
                key={e.id}
                className="cursor-pointer"
                onClick={() => setOpen(open === e.id ? null : e.id)}
              >
                <TableCell className="whitespace-nowrap text-sm">
                  {new Date(e.createdAt).toLocaleString("en-IN", {
                    dateStyle: "short",
                    timeStyle: "medium",
                  })}
                </TableCell>
                <TableCell className="text-sm">
                  {e.admin ? (
                    (e.admin.fullName ?? e.admin.email)
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="font-mono text-xs">{e.action}</TableCell>
                <TableCell className="text-xs">
                  {e.entityType
                    ? `${e.entityType}${e.entityId ? ` · ${e.entityId.slice(0, 8)}…` : ""}`
                    : "—"}
                </TableCell>
                <TableCell className="text-xs">{e.ip ?? "—"}</TableCell>
              </TableRow>,
              open === e.id ? (
                <TableRow key={`${e.id}-details`}>
                  <TableCell colSpan={5} className="bg-muted/40">
                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <p className="mb-1 text-xs font-medium uppercase text-muted-foreground">
                          Before
                        </p>
                        <pre className="max-h-64 overflow-auto rounded bg-background p-2 text-xs">
                          {JSON.stringify(e.before, null, 2) ?? "—"}
                        </pre>
                      </div>
                      <div>
                        <p className="mb-1 text-xs font-medium uppercase text-muted-foreground">
                          After
                        </p>
                        <pre className="max-h-64 overflow-auto rounded bg-background p-2 text-xs">
                          {JSON.stringify(e.after, null, 2) ?? "—"}
                        </pre>
                      </div>
                    </div>
                  </TableCell>
                </TableRow>
              ) : null,
            ])}
          </TableBody>
        </Table>
      </div>
      {meta ? (
        <div className="mt-4 flex items-center justify-end gap-2 text-sm text-muted-foreground">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </Button>
          <span>
            Page {meta.page} of {Math.max(meta.totalPages, 1)} · {meta.total} entries
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= meta.totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      ) : null}
    </>
  );
}

"use client";

import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader } from "@repo/ui/components/card";
import { Input } from "@repo/ui/components/input";
import { toast } from "@repo/ui/components/sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useState } from "react";
import { ErrorBox } from "@/components/auth/field";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { api, errorMessage } from "@/lib/api";

interface Reserved {
  name: string;
  createdAt: string;
}

export function ReservedUsernamesPage() {
  const can = useCan("users.update");
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  const list = useQuery({
    queryKey: ["reserved-usernames", q],
    queryFn: () => api<Reserved[]>(`/admin/reserved-usernames?q=${encodeURIComponent(q)}`),
    enabled: can,
  });
  const done = (msg: string) => {
    void qc.invalidateQueries({ queryKey: ["reserved-usernames"] });
    toast.success(msg);
  };
  const add = useMutation({
    mutationFn: () => api("/admin/reserved-usernames", { method: "POST", body: { name } }),
    onSuccess: () => {
      setName("");
      done("Reserved");
    },
  });
  const remove = useMutation({
    mutationFn: (n: string) =>
      api(`/admin/reserved-usernames/${encodeURIComponent(n)}`, { method: "DELETE" }),
    onSuccess: () => done("Released"),
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (!can) return <NoAccess />;
  const rows = list.data ?? [];
  return (
    <>
      <PageHeader
        title="Reserved usernames"
        description="Names students can't pick at sign-up or in settings (brand names, roles, routes)."
      />
      <Card>
        <CardHeader className="gap-3">
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              add.mutate();
            }}
          >
            <Input
              aria-label="Username to reserve"
              placeholder="username to reserve"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="max-w-xs"
            />
            <Button type="submit" disabled={add.isPending || name.trim().length < 3}>
              Reserve
            </Button>
          </form>
          <ErrorBox message={add.isError ? errorMessage(add.error) : null} />
          <Input
            aria-label="Search reserved"
            placeholder="Search…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="max-w-xs"
          />
          <CardDescription>{rows.length} reserved</CardDescription>
        </CardHeader>
        <CardContent>
          <ErrorBox message={list.isError ? errorMessage(list.error) : null} />
          <ul className="flex flex-wrap gap-2">
            {rows.map((r) => (
              <li
                key={r.name}
                className="flex items-center gap-1 rounded-full border py-0.5 pr-1 pl-3 font-mono text-sm"
              >
                {r.name}
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-6"
                  aria-label={`Release ${r.name}`}
                  disabled={remove.isPending}
                  onClick={() => {
                    if (confirm(`Allow students to use "${r.name}"?`)) remove.mutate(r.name);
                  }}
                >
                  <X className="size-3" />
                </Button>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}

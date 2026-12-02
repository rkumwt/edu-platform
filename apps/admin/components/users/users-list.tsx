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
import { useEffect, useState } from "react";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { apiPage } from "@/lib/api";

interface UserRow {
  id: string;
  publicId: string;
  email: string;
  fullName: string;
  username: string;
  status: "active" | "blocked" | "deleted";
  emailVerified: boolean;
  createdAt: string;
}

export function UsersList() {
  const can = useCan("users.read");
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [status, setStatus] = useState("any");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const id = setTimeout(() => {
      setTerm(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [q]);

  const params = new URLSearchParams({ page: String(page), pageSize: "25" });
  if (term) params.set("q", term);
  if (status !== "any") params.set("status", status);
  const users = useQuery({
    queryKey: ["admin-users", params.toString()],
    queryFn: () => apiPage<UserRow>(`/admin/users?${params}`),
    enabled: can,
    placeholderData: keepPreviousData,
  });

  if (!can) return <NoAccess />;
  const meta = users.data?.meta;

  return (
    <>
      <PageHeader
        title="Users"
        description="Search by name, email, username, phone or public ID (RPX-…)."
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          placeholder="Search…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="max-w-xs"
          aria-label="Search users"
        />
        <Select
          value={status}
          onValueChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-36" aria-label="Status filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="any">Any status</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="blocked">Blocked</SelectItem>
            <SelectItem value="deleted">Deleted</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ID</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Joined</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(users.data?.data ?? []).map((u) => (
              <TableRow key={u.id}>
                <TableCell className="font-mono text-xs">
                  <Link href={`/users/${u.publicId}`} className="hover:underline">
                    {u.publicId}
                  </Link>
                </TableCell>
                <TableCell>
                  <p className="font-medium">{u.fullName}</p>
                  <p className="text-xs text-muted-foreground">@{u.username}</p>
                </TableCell>
                <TableCell className="text-sm">
                  {u.email} {u.emailVerified ? null : <Badge variant="outline">unverified</Badge>}
                </TableCell>
                <TableCell>
                  <Badge variant={u.status === "active" ? "secondary" : "destructive"}>
                    {u.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-sm">
                  {new Date(u.createdAt).toLocaleDateString("en-IN")}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {meta ? (
        <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
          <span>
            {meta.total} user{meta.total === 1 ? "" : "s"}
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <span>
              Page {meta.page} of {Math.max(meta.totalPages, 1)}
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
        </div>
      ) : null}
    </>
  );
}

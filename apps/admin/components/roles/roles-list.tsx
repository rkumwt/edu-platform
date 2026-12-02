"use client";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { Plus } from "lucide-react";
import Link from "next/link";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { useRoles } from "@/hooks/use-lookups";

export function RolesList() {
  const can = useCan("admins.manage");
  const { data: roles = [] } = useRoles(can);
  if (!can) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Roles"
        description="Built-in roles are defined in code; create custom roles for anything else."
        actions={
          <Button asChild>
            <Link href="/roles/new">
              <Plus /> New role
            </Link>
          </Button>
        }
      />
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Role</TableHead>
              <TableHead>Permissions</TableHead>
              <TableHead>Admins</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {roles.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <Link href={`/roles/${r.id}`} className="font-medium hover:underline">
                    {r.name}
                  </Link>{" "}
                  {r.isSystem ? <Badge variant="outline">built-in</Badge> : null}
                  {r.description ? (
                    <p className="text-xs text-muted-foreground">{r.description}</p>
                  ) : null}
                </TableCell>
                <TableCell className="max-w-md">
                  <div className="flex flex-wrap gap-1">
                    {r.permissions.map((p) => (
                      <Badge key={p} variant="secondary" className="font-mono text-[10px]">
                        {p}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell>{r.adminCount}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

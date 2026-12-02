"use client";

import { Button } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";
import { Checkbox } from "@repo/ui/components/checkbox";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { toast } from "@repo/ui/components/sonner";
import { Textarea } from "@repo/ui/components/textarea";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorBox, Field } from "@/components/auth/field";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useAdminMe, useCan } from "@/hooks/use-admin";
import { type RoleRow, useRoles } from "@/hooks/use-lookups";
import { api, errorMessage } from "@/lib/api";

interface PermissionRow {
  key: string;
  group: string;
  description: string;
}

export function RoleForm({ roleId }: { roleId?: string }) {
  const can = useCan("admins.manage");
  const { data: me } = useAdminMe();
  const router = useRouter();
  const qc = useQueryClient();
  const { data: roles } = useRoles(can);
  const catalog = useQuery({
    queryKey: ["permissions"],
    queryFn: () => api<PermissionRow[]>("/admin/roles/permissions"),
    enabled: can,
  });
  const existing = roleId ? roles?.find((r) => r.id === roleId) : undefined;

  if (!can) return <NoAccess />;
  if (roleId && !existing) return <p className="text-sm text-muted-foreground">Loading…</p>;
  return (
    <RoleFormInner
      key={existing?.id ?? "new"}
      existing={existing}
      catalog={catalog.data ?? []}
      myPermissions={me?.permissions ?? []}
      myRoleId={me?.role.id}
      onSaved={() => {
        void qc.invalidateQueries({ queryKey: ["roles"] });
        router.push("/roles");
      }}
    />
  );
}

function RoleFormInner({
  existing,
  catalog,
  myPermissions,
  myRoleId,
  onSaved,
}: {
  existing?: RoleRow;
  catalog: PermissionRow[];
  myPermissions: readonly string[];
  myRoleId?: string;
  onSaved: () => void;
}) {
  const [name, setName] = useState(existing?.name ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [selected, setSelected] = useState<string[]>(existing?.permissions ?? []);
  const readOnly = existing?.isSystem || existing?.id === myRoleId;

  const save = useMutation({
    mutationFn: () => {
      const body = { name, description: description || null, permissions: selected };
      return existing
        ? api(`/admin/roles/${existing.id}`, { method: "PATCH", body })
        : api("/admin/roles", { body });
    },
    onSuccess: () => {
      toast.success("Role saved");
      onSaved();
    },
  });
  const remove = useMutation({
    mutationFn: () => api(`/admin/roles/${existing!.id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Role deleted");
      onSaved();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const groups = [...new Set(catalog.map((p) => p.group))];

  return (
    <>
      <PageHeader
        title={existing ? existing.name : "New role"}
        description={
          existing?.isSystem
            ? "Built-in role: permissions are defined in code and can't be changed here."
            : existing?.id === myRoleId
              ? "This is your own role, so you can't edit it."
              : "You can only grant permissions you have yourself."
        }
      />
      <Card className="max-w-3xl">
        <CardContent className="grid gap-6 pt-6">
          <ErrorBox message={save.isError ? errorMessage(save.error) : null} />
          <Field id="role-name" label="Name">
            <Input
              id="role-name"
              value={name}
              disabled={readOnly}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field id="role-description" label="Description">
            <Textarea
              id="role-description"
              rows={2}
              value={description}
              disabled={readOnly}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <fieldset className="grid gap-4">
            <legend className="mb-2 text-sm font-medium">Permissions</legend>
            {groups.map((group) => (
              <div key={group} className="grid gap-2">
                <p className="text-xs font-medium uppercase text-muted-foreground">{group}</p>
                {catalog
                  .filter((p) => p.group === group)
                  .map((p) => {
                    const grantable = myPermissions.includes(p.key);
                    return (
                      <Label key={p.key} className="flex items-start gap-3 font-normal">
                        <Checkbox
                          checked={selected.includes(p.key)}
                          disabled={readOnly || !grantable}
                          onCheckedChange={(on) =>
                            setSelected((s) => (on ? [...s, p.key] : s.filter((k) => k !== p.key)))
                          }
                        />
                        <span>
                          <span className="font-mono text-xs">{p.key}</span>
                          <span className="block text-sm text-muted-foreground">
                            {p.description}
                            {!grantable ? " (you don't have this)" : ""}
                          </span>
                        </span>
                      </Label>
                    );
                  })}
              </div>
            ))}
          </fieldset>
          {!readOnly ? (
            <div className="flex gap-2">
              <Button disabled={!name || save.isPending} onClick={() => save.mutate()}>
                Save role
              </Button>
              {existing ? (
                <Button
                  variant="destructive"
                  disabled={remove.isPending}
                  onClick={() => confirm(`Delete role "${existing.name}"?`) && remove.mutate()}
                >
                  Delete
                </Button>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}

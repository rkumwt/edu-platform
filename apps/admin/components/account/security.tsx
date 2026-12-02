"use client";

import type { SessionInfo } from "@repo/types";
import { adminChangePasswordSchema } from "@repo/types";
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
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ErrorBox, Field } from "@/components/auth/field";
import { OtpInput } from "@/components/auth/otp-input";
import { PageHeader } from "@/components/panel/shell";
import { useAdminMe } from "@/hooks/use-admin";
import { api, errorMessage } from "@/lib/api";

export function AccountSecurity() {
  const { data: me } = useAdminMe();
  const qc = useQueryClient();
  const sessions = useQuery({
    queryKey: ["admin-sessions"],
    queryFn: () => api<SessionInfo[]>("/admin/auth/sessions"),
  });
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", code: "" });
  const [fieldError, setFieldError] = useState<string | null>(null);

  const change = useMutation({
    mutationFn: () => api("/admin/auth/password", { body: form }),
    onSuccess: () => {
      setForm({ currentPassword: "", newPassword: "", code: "" });
      void qc.invalidateQueries({ queryKey: ["admin-sessions"] });
      toast.success("Password changed. Other sessions were signed out.");
    },
  });
  const revoke = useMutation({
    mutationFn: (id: string) => api(`/admin/auth/sessions/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin-sessions"] }),
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <>
      <PageHeader
        title="Account security"
        description={me ? `${me.email} · ${me.role.name}` : undefined}
      />
      <div className="grid max-w-3xl gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Two-factor authentication</CardTitle>
            <CardDescription>
              {me?.twoFactorEnabled ? "On. Required for every admin sign-in." : "Not set up."}
            </CardDescription>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Change password</CardTitle>
            <CardDescription>
              Needs a fresh code from your authenticator app. Other sessions are signed out.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-4 sm:max-w-sm"
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = adminChangePasswordSchema.safeParse(form);
                if (!parsed.success)
                  return setFieldError(parsed.error.issues[0]?.message ?? "Check the form");
                setFieldError(null);
                change.mutate();
              }}
            >
              <ErrorBox
                message={fieldError ?? (change.isError ? errorMessage(change.error) : null)}
              />
              <Field id="cur" label="Current password">
                <Input
                  id="cur"
                  type="password"
                  autoComplete="current-password"
                  value={form.currentPassword}
                  onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
                />
              </Field>
              <Field id="new" label="New password" hint="At least 8 characters">
                <Input
                  id="new"
                  type="password"
                  autoComplete="new-password"
                  value={form.newPassword}
                  onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                />
              </Field>
              <Field id="code" label="Authenticator code">
                <OtpInput value={form.code} onChange={(code) => setForm({ ...form, code })} />
              </Field>
              <Button type="submit" className="justify-self-start" disabled={change.isPending}>
                Change password
              </Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Admin sessions</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y rounded-md border">
              {(sessions.data ?? []).map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate">{s.userAgent ?? "Unknown device"}</span>
                    <span className="text-xs text-muted-foreground">
                      {s.ip ?? "—"} · since {new Date(s.createdAt).toLocaleString("en-IN")}
                    </span>
                  </span>
                  {s.current ? (
                    <Badge variant="secondary">This session</Badge>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => revoke.mutate(s.id)}>
                      Sign out
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

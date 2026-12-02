"use client";

import { acceptInviteSchema } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Input } from "@repo/ui/components/input";
import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { saveSetupToken } from "@/lib/setup-token";
import { ErrorBox, Field } from "./field";

export function InviteForm() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const preview = useQuery({
    queryKey: ["invite", token],
    queryFn: () =>
      api<{ email: string; roleName: string; expiresAt: string }>(
        `/admin/auth/invites/${encodeURIComponent(token)}`,
        { noRefresh: true },
      ),
    enabled: token.length > 0,
    retry: false,
  });
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = acceptInviteSchema.safeParse({ token, fullName, password });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setErrors({});
    setBusy(true);
    setError(null);
    try {
      const { setupToken } = await api<{ setupToken: string }>("/admin/auth/invites/accept", {
        body: parsed.data,
        noRefresh: true,
      });
      saveSetupToken(setupToken);
      router.replace("/setup-2fa");
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  if (!token || preview.isError) {
    return (
      <ErrorBox
        message={
          preview.isError ? errorMessage(preview.error) : "This invitation link is incomplete."
        }
      />
    );
  }
  if (!preview.data)
    return <p className="text-center text-sm text-muted-foreground">Checking invitation…</p>;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1>Join the admin team</h1>
        </CardTitle>
        <CardDescription>
          You&apos;re joining as <b>{preview.data.roleName}</b> with {preview.data.email}. Next
          you&apos;ll set up two-factor authentication.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <ErrorBox message={error} />
          <Field id="fullName" label="Full name" error={errors.fullName}>
            <Input
              id="fullName"
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </Field>
          <Field
            id="password"
            label="Choose a password"
            error={errors.password}
            hint="At least 8 characters"
          >
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Continue"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

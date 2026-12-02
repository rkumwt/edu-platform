"use client";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { Input } from "@repo/ui/components/input";
import { toast } from "@repo/ui/components/sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { ErrorBox, Field } from "@/components/auth/field";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { ModerationCard } from "@/components/users/moderation-card";
import { useCan } from "@/hooks/use-admin";
import { api, errorMessage } from "@/lib/api";

interface UserDetail {
  id: string;
  publicId: string;
  email: string;
  status: "active" | "blocked" | "deleted";
  emailVerified: boolean;
  hasPassword: boolean;
  linkedProviders: string[];
  referralCode: string;
  signupReferralCode: string | null;
  referredBy: { publicId: string; email: string } | null;
  referredCount: number;
  activeSessions: number;
  createdAt: string;
  lastLoginAt: string | null;
  profile: {
    fullName: string;
    username: string;
    district?: string | null;
    city?: string | null;
    phone?: string | null;
    preferredLanguage?: string;
  } | null;
  targetExams: { id: string; name: string }[];
  profileCompletion: number | null;
  moderation: { profileHiddenAt: string | null; profileHiddenReason: string | null };
}

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-2 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="col-span-2">{children}</dd>
    </div>
  );
}

export function UserDetailView({ publicId }: { publicId: string }) {
  const canRead = useCan("users.read");
  const canEdit = useCan("users.update");
  const qc = useQueryClient();
  const key = ["admin-user", publicId];
  const user = useQuery({
    queryKey: key,
    queryFn: () => api<UserDetail>(`/admin/users/${publicId}`),
    enabled: canRead,
  });
  const [edit, setEdit] = useState<{ fullName: string; username: string; email: string } | null>(
    null,
  );

  const save = useMutation({
    mutationFn: (body: Record<string, string>) =>
      api<UserDetail>(`/admin/users/${publicId}`, { method: "PATCH", body }),
    onSuccess: (u) => {
      qc.setQueryData(key, u);
      setEdit(null);
      toast.success("Saved");
    },
  });
  const block = useMutation({
    mutationFn: (blocked: boolean) =>
      api(`/admin/users/${publicId}/${blocked ? "block" : "unblock"}`, { method: "POST" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: key });
      toast.success("Updated");
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (!canRead) return <NoAccess />;
  if (user.isError) return <ErrorBox message={errorMessage(user.error)} />;
  const u = user.data;
  if (!u) return <p className="text-sm text-muted-foreground">Loading…</p>;

  const submit = () => {
    if (!edit) return;
    const changed = Object.fromEntries(
      Object.entries(edit).filter(
        ([k, v]) => v !== (k === "email" ? u.email : u.profile?.[k as "fullName" | "username"]),
      ),
    );
    if (Object.keys(changed).length) save.mutate(changed);
    else setEdit(null);
  };

  return (
    <>
      <PageHeader
        title={u.profile?.fullName ?? u.email}
        description={`${u.publicId} · joined ${fmt(u.createdAt)}`}
        actions={
          canEdit && u.status !== "deleted" ? (
            <div className="flex gap-2">
              {!edit ? (
                <Button
                  variant="outline"
                  onClick={() =>
                    setEdit({
                      fullName: u.profile?.fullName ?? "",
                      username: u.profile?.username ?? "",
                      email: u.email,
                    })
                  }
                >
                  Edit
                </Button>
              ) : null}
              <Button
                variant={u.status === "blocked" ? "outline" : "destructive"}
                disabled={block.isPending}
                onClick={() => {
                  const blocking = u.status !== "blocked";
                  if (!blocking || confirm("Block this student? They'll be signed out everywhere."))
                    block.mutate(blocking);
                }}
              >
                {u.status === "blocked" ? "Unblock" : "Block"}
              </Button>
            </div>
          ) : null
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Account</CardTitle>
          </CardHeader>
          <CardContent>
            {edit ? (
              <form
                className="grid gap-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
              >
                <ErrorBox message={save.isError ? errorMessage(save.error) : null} />
                <Field id="u-name" label="Full name">
                  <Input
                    id="u-name"
                    value={edit.fullName}
                    onChange={(e) => setEdit({ ...edit, fullName: e.target.value })}
                  />
                </Field>
                <Field id="u-username" label="Username">
                  <Input
                    id="u-username"
                    value={edit.username}
                    onChange={(e) => setEdit({ ...edit, username: e.target.value })}
                  />
                </Field>
                <Field id="u-email" label="Email" hint="Changing it marks the email unverified.">
                  <Input
                    id="u-email"
                    type="email"
                    value={edit.email}
                    onChange={(e) => setEdit({ ...edit, email: e.target.value })}
                  />
                </Field>
                <div className="flex gap-2">
                  <Button type="submit" disabled={save.isPending}>
                    Save
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setEdit(null)}>
                    Cancel
                  </Button>
                </div>
              </form>
            ) : (
              <dl>
                <Row label="Status">
                  <Badge variant={u.status === "active" ? "secondary" : "destructive"}>
                    {u.status}
                  </Badge>
                </Row>
                <Row label="Email">
                  {u.email}{" "}
                  {u.emailVerified ? (
                    <Badge variant="outline">verified</Badge>
                  ) : (
                    <Badge variant="outline">unverified</Badge>
                  )}
                </Row>
                <Row label="Username">@{u.profile?.username}</Row>
                <Row label="Sign-in methods">
                  {[u.hasPassword ? "password" : null, ...u.linkedProviders]
                    .filter(Boolean)
                    .join(", ") || "—"}
                </Row>
                <Row label="Active sessions">{u.activeSessions}</Row>
                <Row label="Last sign-in">{fmt(u.lastLoginAt)}</Row>
              </dl>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Profile & referrals</CardTitle>
          </CardHeader>
          <CardContent>
            <dl>
              <Row label="Phone">{u.profile?.phone ?? "—"}</Row>
              <Row label="District / city">
                {[u.profile?.district, u.profile?.city].filter(Boolean).join(" / ") || "—"}
              </Row>
              <Row label="Language">{u.profile?.preferredLanguage ?? "—"}</Row>
              <Row label="Target exams">{u.targetExams.map((e) => e.name).join(", ") || "—"}</Row>
              <Row label="Profile">
                {u.profileCompletion === null ? "—" : `${u.profileCompletion}% complete`}
              </Row>
              <Row label="Referral code">
                <span className="font-mono">{u.referralCode}</span> · referred {u.referredCount}
              </Row>
              <Row label="Signed up with code">{u.signupReferralCode ?? "—"}</Row>
              <Row label="Referred by">
                {u.referredBy ? (
                  <Link href={`/users/${u.referredBy.publicId}`} className="hover:underline">
                    {u.referredBy.publicId} ({u.referredBy.email})
                  </Link>
                ) : (
                  "—"
                )}
              </Row>
            </dl>
          </CardContent>
        </Card>
        {u.status !== "deleted" ? (
          <ModerationCard
            publicId={u.publicId}
            username={u.profile?.username ?? null}
            hiddenAt={u.moderation.profileHiddenAt}
            hiddenReason={u.moderation.profileHiddenReason}
            canEdit={canEdit}
          />
        ) : null}
      </div>
    </>
  );
}

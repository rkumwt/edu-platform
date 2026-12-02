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
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ErrorBox, Field } from "@/components/auth/field";
import { WEB_URL } from "@/lib/config";
import { api, errorMessage } from "@/lib/api";

/** Hide a student's public profile (and anonymise them on leaderboards). */
export function ModerationCard({
  publicId,
  username,
  hiddenAt,
  hiddenReason,
  canEdit,
}: {
  publicId: string;
  username: string | null;
  hiddenAt: string | null;
  hiddenReason: string | null;
  canEdit: boolean;
}) {
  const qc = useQueryClient();
  const [reason, setReason] = useState("");
  const set = useMutation({
    mutationFn: (hidden: boolean) =>
      api(`/admin/users/${publicId}/profile-visibility`, {
        method: "POST",
        body: hidden ? { hidden, reason } : { hidden },
      }),
    onSuccess: (_, hidden) => {
      setReason("");
      void qc.invalidateQueries({ queryKey: ["admin-user", publicId] });
      toast.success(hidden ? "Profile hidden" : "Profile visible again");
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Public profile
          {hiddenAt ? <Badge variant="destructive">hidden</Badge> : null}
        </CardTitle>
        <CardDescription>
          Hiding removes the student&apos;s page at /u/{username ?? "…"} and shows them as anonymous
          on leaderboards.{" "}
          {username && !hiddenAt ? (
            <a
              href={`${WEB_URL}/en/u/${username}`}
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              Open profile
            </a>
          ) : null}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <ErrorBox message={set.isError ? errorMessage(set.error) : null} />
        {hiddenAt ? (
          <>
            <p className="text-sm">
              Hidden {new Date(hiddenAt).toLocaleString("en-IN")}: <em>{hiddenReason}</em>
            </p>
            {canEdit ? (
              <Button
                variant="outline"
                className="justify-self-start"
                disabled={set.isPending}
                onClick={() => set.mutate(false)}
              >
                Unhide profile
              </Button>
            ) : null}
          </>
        ) : canEdit ? (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              set.mutate(true);
            }}
          >
            <Field id="hide-reason" label="Reason (kept in the activity log)">
              <Input
                id="hide-reason"
                value={reason}
                maxLength={500}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
            <Button
              type="submit"
              variant="destructive"
              className="justify-self-start"
              disabled={set.isPending || reason.trim().length < 3}
            >
              Hide profile
            </Button>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">Visible</p>
        )}
      </CardContent>
    </Card>
  );
}

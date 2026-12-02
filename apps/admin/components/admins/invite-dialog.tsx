"use client";

import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/components/dialog";
import { Input } from "@repo/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "@repo/ui/components/sonner";
import { ErrorBox, Field } from "@/components/auth/field";
import { useAdminMe } from "@/hooks/use-admin";
import { useRoles } from "@/hooks/use-lookups";
import { api, errorMessage } from "@/lib/api";
import { ExamPicker } from "./exam-picker";

export function InviteDialog() {
  const qc = useQueryClient();
  const { data: me } = useAdminMe();
  const { data: roles = [] } = useRoles();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [roleId, setRoleId] = useState("");
  const [examIds, setExamIds] = useState<string[]>([]);
  const invite = useMutation({
    mutationFn: () =>
      api<{ url: string; email: string }>("/admin/admins/invites", {
        body: { email, roleId, examIds },
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin-invites"] }),
  });
  // Only roles whose permissions you hold can be handed out (the API enforces this too).
  const grantable = roles.filter((r) =>
    r.permissions.every((p) => me?.permissions.includes(p as never)),
  );

  const reset = () => {
    setEmail("");
    setRoleId("");
    setExamIds([]);
    invite.reset();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <UserPlus /> Invite admin
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite an admin</DialogTitle>
          <DialogDescription>
            They get an email with a link valid for 48 hours, then set a password and 2FA.
          </DialogDescription>
        </DialogHeader>
        {invite.data ? (
          <div className="grid gap-3">
            <p className="text-sm">
              Invitation sent to <b>{invite.data.email}</b>. You can also share this link directly
              (shown once):
            </p>
            <div className="flex gap-2">
              <Input readOnly value={invite.data.url} className="font-mono text-xs" />
              <Button
                variant="outline"
                size="icon"
                aria-label="Copy link"
                onClick={() =>
                  void navigator.clipboard
                    .writeText(invite.data!.url)
                    .then(() => toast.success("Copied"))
                }
              >
                <Copy />
              </Button>
            </div>
            <DialogFooter>
              <Button onClick={() => setOpen(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              invite.mutate();
            }}
          >
            <ErrorBox message={invite.isError ? errorMessage(invite.error) : null} />
            <Field id="invite-email" label="Email">
              <Input
                id="invite-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field id="invite-role" label="Role">
              <Select value={roleId} onValueChange={setRoleId}>
                <SelectTrigger id="invite-role" className="w-full">
                  <SelectValue placeholder="Choose a role" />
                </SelectTrigger>
                <SelectContent>
                  {grantable.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field id="invite-exams" label="Exam access">
              <ExamPicker value={examIds} onChange={setExamIds} />
            </Field>
            <DialogFooter>
              <Button type="submit" disabled={!email || !roleId || invite.isPending}>
                Send invitation
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

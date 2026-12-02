"use client";

import type { AdminNotificationDto, NotificationAudience } from "@repo/types";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { Textarea } from "@repo/ui/components/textarea";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Clock, Send } from "lucide-react";
import { useState } from "react";
import { ErrorBox, Field } from "@/components/auth/field";
import { Pager } from "@/components/content/shared";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useAdminMe, useCan } from "@/hooks/use-admin";
import { api, apiPage, errorMessage } from "@/lib/api";

interface ExamRow {
  id: string;
  name: string;
}
interface Reach {
  enabled: boolean;
  users: number;
  devices: number;
}
interface Draft {
  title: string;
  body: string;
  url: string;
  audience: NotificationAudience;
  examId: string;
}

const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Engagement → Notifications: send a push to all students or one exam's students. */
export function NotificationsPage() {
  const can = useCan("notifications.send");
  const { data: me } = useAdminMe();
  const qc = useQueryClient();
  const scoped = me?.examIds ?? null;
  const [draft, setDraft] = useState<Draft>({
    title: "",
    body: "",
    url: "",
    audience: scoped ? "exam" : "all",
    examId: scoped?.[0] ?? "",
  });
  const [page, setPage] = useState(1);

  const exams = useQuery({
    queryKey: ["admin-exams"],
    queryFn: () => api<ExamRow[]>("/admin/exams"),
    enabled: can,
  });
  const examOptions = (exams.data ?? []).filter((e) => !scoped || scoped.includes(e.id));
  const examId = draft.examId || examOptions[0]?.id || "";
  const target = draft.audience === "exam" ? `audience=exam&examId=${examId}` : "audience=all";

  const reach = useQuery({
    queryKey: ["notification-reach", target],
    queryFn: () => api<Reach>(`/admin/notifications/reach?${target}`),
    enabled: can && (draft.audience === "all" || Boolean(examId)),
  });
  const history = useQuery({
    queryKey: ["admin-notifications", page],
    queryFn: () => apiPage<AdminNotificationDto>(`/admin/notifications?page=${page}`),
    enabled: can,
    // Keep counters moving while something is still sending.
    refetchInterval: (q) => (q.state.data?.data.some((n) => n.status !== "sent") ? 2_000 : false),
  });

  const send = useMutation({
    mutationFn: () =>
      api<AdminNotificationDto>("/admin/notifications", {
        body: {
          title: draft.title,
          body: draft.body,
          url: draft.url,
          audience: draft.audience,
          ...(draft.audience === "exam" ? { examId } : {}),
        },
      }),
    onSuccess: () => {
      toast.success("Notification queued");
      setDraft((d) => ({ ...d, title: "", body: "", url: "" }));
      setPage(1);
      void qc.invalidateQueries({ queryKey: ["admin-notifications"] });
    },
  });
  const reminders = useMutation({
    mutationFn: () => api("/admin/notifications/reminders/run", { method: "POST" }),
    onSuccess: () => toast.success("Reminder check queued"),
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (!can) return <NoAccess />;
  const disabled = reach.data && !reach.data.enabled;

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Push notifications to students' phones and browsers. Students choose which kinds they get; announcements respect that choice."
        actions={
          <Button
            variant="outline"
            onClick={() => reminders.mutate()}
            disabled={reminders.isPending}
          >
            <Clock /> Run reminders now
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Card>
          <CardHeader>
            <CardTitle>New notification</CardTitle>
            <CardDescription>
              Test reminders, plan expiry and points expiry go out automatically every hour.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                send.mutate();
              }}
            >
              {disabled ? (
                <ErrorBox message="Push is not configured on the server: set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in apps/api/.env (generate with `pnpm cli push:vapid`)." />
              ) : null}
              <Field id="n-audience" label="Send to">
                <select
                  id="n-audience"
                  className={selectClass}
                  value={draft.audience}
                  onChange={(e) =>
                    setDraft({ ...draft, audience: e.target.value as NotificationAudience })
                  }
                >
                  {!scoped ? <option value="all">All students</option> : null}
                  <option value="exam">Students preparing for one exam</option>
                </select>
              </Field>
              {draft.audience === "exam" ? (
                <Field id="n-exam" label="Exam">
                  <select
                    id="n-exam"
                    className={selectClass}
                    value={examId}
                    onChange={(e) => setDraft({ ...draft, examId: e.target.value })}
                  >
                    {examOptions.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </Field>
              ) : null}
              <Field id="n-title" label="Title" hint="Up to 80 characters. Shown in bold.">
                <Input
                  id="n-title"
                  maxLength={80}
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                />
              </Field>
              <Field id="n-body" label="Message" hint="Up to 240 characters.">
                <Textarea
                  id="n-body"
                  maxLength={240}
                  rows={3}
                  value={draft.body}
                  onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                />
              </Field>
              <Field
                id="n-url"
                label="Open this page on tap (optional)"
                hint="A path on the student site, e.g. /en/tests or /hi/pricing."
              >
                <Input
                  id="n-url"
                  placeholder="/en/tests"
                  value={draft.url}
                  onChange={(e) => setDraft({ ...draft, url: e.target.value })}
                />
              </Field>
              <ErrorBox message={send.isError ? errorMessage(send.error) : null} />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground" aria-live="polite">
                  {reach.data
                    ? `Reaches ${reach.data.users} student${reach.data.users === 1 ? "" : "s"} on ${reach.data.devices} device${reach.data.devices === 1 ? "" : "s"}`
                    : " "}
                </p>
                <Button type="submit" disabled={send.isPending || !!disabled}>
                  <Send /> Send now
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sent</CardTitle>
          </CardHeader>
          <CardContent>
            {history.data && history.data.data.length === 0 ? (
              <div className="grid justify-items-center gap-2 py-10 text-center text-sm text-muted-foreground">
                <BellRing className="size-6" aria-hidden />
                Nothing sent yet.
              </div>
            ) : (
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Notification</TableHead>
                      <TableHead>Audience</TableHead>
                      <TableHead className="text-right">Delivered</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(history.data?.data ?? []).map((n) => (
                      <TableRow key={n.id}>
                        <TableCell className="max-w-72">
                          <p className="truncate font-medium">{n.title}</p>
                          <p className="truncate text-xs text-muted-foreground">{n.body}</p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(n.createdAt).toLocaleString("en-IN")}
                            {n.sentBy ? ` · ${n.sentBy.name}` : ""}
                          </p>
                        </TableCell>
                        <TableCell>{n.exam ? n.exam.name : "All students"}</TableCell>
                        <TableCell className="text-right">
                          {n.status === "sent" ? (
                            <>
                              <p>
                                {n.delivered} / {n.recipients}
                              </p>
                              {n.failed ? (
                                <p className="text-xs text-muted-foreground">{n.failed} failed</p>
                              ) : null}
                            </>
                          ) : (
                            <Badge variant="secondary">{n.status}</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            {history.data && history.data.meta.totalPages > 1 ? (
              <Pager
                page={history.data.meta.page}
                totalPages={history.data.meta.totalPages}
                total={history.data.meta.total}
                onPage={setPage}
              />
            ) : null}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

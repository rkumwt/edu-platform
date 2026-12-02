"use client";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { Input } from "@repo/ui/components/input";
import { toast } from "@repo/ui/components/sonner";
import { Textarea } from "@repo/ui/components/textarea";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useState } from "react";
import { ErrorBox, Field } from "@/components/auth/field";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { api, apiPage, errorMessage } from "@/lib/api";
import { StatusBadge, WorkflowButtons } from "./shared";

interface TestDetail {
  id: string;
  examId: string;
  title: string;
  description: string | null;
  durationMin: number;
  marksPerQuestion: number;
  negativeMarks: number;
  isFree: boolean;
  availableFrom: string | null;
  availableUntil: string | null;
  status: "draft" | "in_review" | "published";
  reviewNote: string | null;
  _count: { attempts: number };
  questions: {
    id: string;
    position: number;
    text: string;
    status: string;
    difficulty: string;
    language: string;
    subject: { name: string };
  }[];
}
interface BankRow {
  id: string;
  text: string;
  difficulty: string;
  language: string;
  subject: { name: string };
}

const toLocal = (iso: string | null) =>
  iso
    ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 16)
    : "";
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null);

export function TestBuilder({ id }: { id: string }) {
  const can = useCan("content.manage");
  const qc = useQueryClient();
  const key = ["test", id];
  const test = useQuery({
    queryKey: key,
    queryFn: () => api<TestDetail>(`/admin/content/tests/${id}`),
    enabled: can,
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: key });

  if (!can) return <NoAccess />;
  if (test.isError) return <ErrorBox message={errorMessage(test.error)} />;
  if (!test.data) return <p className="text-sm text-muted-foreground">Loading…</p>;
  return (
    <Builder
      key={test.data.status + test.data.questions.length}
      test={test.data}
      refresh={refresh}
    />
  );
}

function Builder({ test, refresh }: { test: TestDetail; refresh: () => void }) {
  const locked = test.status === "published";
  const [settings, setSettings] = useState({
    title: test.title,
    description: test.description ?? "",
    durationMin: test.durationMin,
    marksPerQuestion: test.marksPerQuestion,
    negativeMarks: test.negativeMarks,
    isFree: test.isFree,
    availableFrom: toLocal(test.availableFrom),
    availableUntil: toLocal(test.availableUntil),
  });
  const [ids, setIds] = useState(test.questions.map((q) => q.id));
  const [search, setSearch] = useState("");
  const known = new Map(test.questions.map((q) => [q.id, q]));
  const bank = useQuery({
    queryKey: ["bank", test.examId, search],
    queryFn: () =>
      apiPage<BankRow>(
        `/admin/content/questions?examId=${test.examId}&status=published&pageSize=50${search ? `&q=${encodeURIComponent(search)}` : ""}`,
      ),
    enabled: !locked,
  });
  for (const b of bank.data?.data ?? [])
    if (!known.has(b.id)) known.set(b.id, { ...b, position: 0, status: "published" });

  const saveSettings = useMutation({
    mutationFn: () =>
      api(`/admin/content/tests/${test.id}`, {
        method: "PATCH",
        body: {
          ...settings,
          description: settings.description || null,
          availableFrom: fromLocal(settings.availableFrom),
          availableUntil: fromLocal(settings.availableUntil),
        },
      }),
    onSuccess: () => {
      toast.success("Settings saved");
      refresh();
    },
  });
  const saveQuestions = useMutation({
    mutationFn: () =>
      api(`/admin/content/tests/${test.id}/questions`, {
        method: "PUT",
        body: { questionIds: ids },
      }),
    onSuccess: () => {
      toast.success("Questions saved");
      refresh();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  const move = (i: number, d: -1 | 1) =>
    setIds((list) => {
      const next = [...list];
      [next[i], next[i + d]] = [next[i + d]!, next[i]!];
      return next;
    });
  const dirty = ids.join() !== test.questions.map((q) => q.id).join();

  return (
    <>
      <PageHeader
        title={test.title}
        description={`${test.questions.length} questions · ${test.durationMin} min · ${test._count.attempts} attempts`}
        actions={
          <div className="flex items-center gap-3">
            <StatusBadge status={test.status} />
            <WorkflowButtons kind="tests" id={test.id} status={test.status} onDone={refresh} />
          </div>
        }
      />
      {test.reviewNote ? <ErrorBox message={`Reviewer: ${test.reviewNote}`} /> : null}
      {locked ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Published tests are read-only. Unpublish to make changes.
        </p>
      ) : null}
      <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Questions ({ids.length})</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            {ids.map((qid, i) => {
              const q = known.get(qid);
              return (
                <div key={qid} className="flex items-start gap-2 rounded-md border p-2 text-sm">
                  <span className="w-6 font-mono text-muted-foreground">{i + 1}.</span>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2">{q?.text ?? qid}</p>
                    {q ? (
                      <div className="mt-1 flex gap-1">
                        <Badge variant="outline">{q.subject.name}</Badge>
                        <Badge variant="outline">{q.difficulty}</Badge>
                        {q.status !== "published" ? (
                          <Badge variant="destructive">{q.status}</Badge>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  {!locked ? (
                    <div className="flex">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-7"
                        aria-label="Move up"
                        disabled={i === 0}
                        onClick={() => move(i, -1)}
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-7"
                        aria-label="Move down"
                        disabled={i === ids.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDown />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-7"
                        aria-label="Remove"
                        onClick={() => setIds(ids.filter((x) => x !== qid))}
                      >
                        <X />
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })}
            {!locked ? (
              <Button
                className="justify-self-start"
                disabled={!dirty || saveQuestions.isPending}
                onClick={() => saveQuestions.mutate()}
              >
                Save question list
              </Button>
            ) : null}
          </CardContent>
        </Card>
        <div className="grid content-start gap-6">
          {!locked ? (
            <Card>
              <CardHeader>
                <CardTitle>Add published questions</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2">
                <Input
                  placeholder="Search…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Search question bank"
                />
                <div className="grid max-h-96 gap-1 overflow-auto">
                  {(bank.data?.data ?? [])
                    .filter((b) => !ids.includes(b.id))
                    .map((b) => (
                      <button
                        key={b.id}
                        className="flex items-start gap-2 rounded-md p-2 text-left text-sm hover:bg-muted"
                        onClick={() => setIds([...ids, b.id])}
                      >
                        <Plus className="mt-0.5 size-4 shrink-0" />
                        <span className="line-clamp-2">{b.text}</span>
                      </button>
                    ))}
                </div>
              </CardContent>
            </Card>
          ) : null}
          <Card>
            <CardHeader>
              <CardTitle>Settings</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="grid gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  saveSettings.mutate();
                }}
              >
                <fieldset disabled={locked} className="grid gap-3">
                  <ErrorBox
                    message={saveSettings.isError ? errorMessage(saveSettings.error) : null}
                  />
                  <Field id="s-title" label="Title">
                    <Input
                      id="s-title"
                      value={settings.title}
                      onChange={(e) => setSettings({ ...settings, title: e.target.value })}
                    />
                  </Field>
                  <Field id="s-desc" label="Description">
                    <Textarea
                      id="s-desc"
                      rows={2}
                      value={settings.description}
                      onChange={(e) => setSettings({ ...settings, description: e.target.value })}
                    />
                  </Field>
                  <div className="grid grid-cols-3 gap-3">
                    <Field id="s-dur" label="Minutes">
                      <Input
                        id="s-dur"
                        type="number"
                        min={1}
                        value={settings.durationMin}
                        onChange={(e) =>
                          setSettings({ ...settings, durationMin: Number(e.target.value) })
                        }
                      />
                    </Field>
                    <Field id="s-plus" label="Marks">
                      <Input
                        id="s-plus"
                        type="number"
                        step="0.01"
                        value={settings.marksPerQuestion}
                        onChange={(e) =>
                          setSettings({ ...settings, marksPerQuestion: Number(e.target.value) })
                        }
                      />
                    </Field>
                    <Field id="s-minus" label="Negative">
                      <Input
                        id="s-minus"
                        type="number"
                        step="0.01"
                        value={settings.negativeMarks}
                        onChange={(e) =>
                          setSettings({ ...settings, negativeMarks: Number(e.target.value) })
                        }
                      />
                    </Field>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Field id="s-from" label="Opens (optional)">
                      <Input
                        id="s-from"
                        type="datetime-local"
                        value={settings.availableFrom}
                        onChange={(e) =>
                          setSettings({ ...settings, availableFrom: e.target.value })
                        }
                      />
                    </Field>
                    <Field id="s-until" label="Closes (optional)">
                      <Input
                        id="s-until"
                        type="datetime-local"
                        value={settings.availableUntil}
                        onChange={(e) =>
                          setSettings({ ...settings, availableUntil: e.target.value })
                        }
                      />
                    </Field>
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={settings.isFree}
                      onChange={(e) => setSettings({ ...settings, isFree: e.target.checked })}
                    />{" "}
                    Free test
                  </label>
                  <Button
                    type="submit"
                    className="justify-self-start"
                    disabled={saveSettings.isPending}
                  >
                    Save settings
                  </Button>
                </fieldset>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

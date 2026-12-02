"use client";

import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { Input } from "@repo/ui/components/input";
import { toast } from "@repo/ui/components/sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { ErrorBox, Field } from "@/components/auth/field";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { api, errorMessage } from "@/lib/api";
import { ExamSelect, type SubjectTree, useScopedExams, useSubjects } from "./shared";

type Editing =
  | { kind: "subject"; id?: string; name: string; nameHi: string; slug: string; sortOrder: number }
  | {
      kind: "topic";
      id?: string;
      subjectId: string;
      name: string;
      nameHi: string;
      slug: string;
      sortOrder: number;
    };

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function SubjectsPage() {
  const can = useCan("content.manage");
  const exams = useScopedExams();
  const [examId, setExamId] = useState("");
  const selected = examId || exams[0]?.id || "";
  const subjects = useSubjects(selected || undefined);
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Editing | null>(null);

  const save = useMutation({
    mutationFn: (e: Editing) => {
      const body = { name: e.name, nameHi: e.nameHi, slug: e.slug, sortOrder: e.sortOrder };
      if (e.kind === "subject")
        return e.id
          ? api(`/admin/content/subjects/${e.id}`, { method: "PATCH", body })
          : api("/admin/content/subjects", { body: { ...body, examId: selected } });
      return e.id
        ? api(`/admin/content/subjects/topics/${e.id}`, { method: "PATCH", body })
        : api("/admin/content/subjects/topics", { body: { ...body, subjectId: e.subjectId } });
    },
    onSuccess: () => {
      setEditing(null);
      void qc.invalidateQueries({ queryKey: ["subjects"] });
      toast.success("Saved");
    },
  });
  const remove = useMutation({
    mutationFn: (p: string) => api(p, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["subjects"] }),
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (!can) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Subjects & topics"
        description="The syllabus tree. Notes, PDFs and questions are filed under these."
        actions={
          <div className="flex gap-2">
            <ExamSelect value={selected} onChange={setExamId} />
            <Button
              disabled={!selected}
              onClick={() =>
                setEditing({
                  kind: "subject",
                  name: "",
                  nameHi: "",
                  slug: "",
                  sortOrder: subjects.data?.length ?? 0,
                })
              }
            >
              <Plus /> Subject
            </Button>
          </div>
        }
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {(subjects.data ?? []).map((s: SubjectTree) => (
          <Card key={s.id}>
            <CardHeader className="flex flex-row items-start justify-between gap-2">
              <div>
                <CardTitle>{s.name}</CardTitle>
                <p className="text-sm text-muted-foreground">
                  {s.nameHi} · <span className="font-mono">{s.slug}</span>
                </p>
              </div>
              <div className="flex gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Edit ${s.name}`}
                  onClick={() => setEditing({ kind: "subject", ...s })}
                >
                  <Pencil />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Delete ${s.name}`}
                  onClick={() =>
                    confirm(`Delete ${s.name}?`) && remove.mutate(`/admin/content/subjects/${s.id}`)
                  }
                >
                  <Trash2 />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="grid gap-1">
              {s.topics.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-md px-2 py-1 text-sm hover:bg-muted"
                >
                  <span>
                    {t.name} <span className="text-muted-foreground">· {t.nameHi}</span>
                  </span>
                  <span className="flex gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label={`Edit ${t.name}`}
                      onClick={() => setEditing({ kind: "topic", subjectId: s.id, ...t })}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label={`Delete ${t.name}`}
                      onClick={() =>
                        confirm(`Delete ${t.name}?`) &&
                        remove.mutate(`/admin/content/subjects/topics/${t.id}`)
                      }
                    >
                      <Trash2 />
                    </Button>
                  </span>
                </div>
              ))}
              <Button
                size="sm"
                variant="ghost"
                className="justify-self-start"
                onClick={() =>
                  setEditing({
                    kind: "topic",
                    subjectId: s.id,
                    name: "",
                    nameHi: "",
                    slug: "",
                    sortOrder: s.topics.length,
                  })
                }
              >
                <Plus /> Topic
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
      {subjects.data?.length === 0 ? (
        <p className="text-sm text-muted-foreground">No subjects yet for this exam.</p>
      ) : null}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing?.id ? "Edit" : "New"} {editing?.kind}
            </DialogTitle>
          </DialogHeader>
          {editing ? (
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate(editing);
              }}
            >
              <ErrorBox message={save.isError ? errorMessage(save.error) : null} />
              <Field id="ed-name" label="Name (English)">
                <Input
                  id="ed-name"
                  value={editing.name}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      name: e.target.value,
                      slug: editing.id ? editing.slug : slugify(e.target.value),
                    })
                  }
                />
              </Field>
              <Field id="ed-name-hi" label="Name (Hindi)">
                <Input
                  id="ed-name-hi"
                  value={editing.nameHi}
                  onChange={(e) => setEditing({ ...editing, nameHi: e.target.value })}
                />
              </Field>
              <Field id="ed-slug" label="Slug" hint="Used in URLs and CSV imports">
                <Input
                  id="ed-slug"
                  className="font-mono"
                  value={editing.slug}
                  onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                />
              </Field>
              <Field id="ed-order" label="Order">
                <Input
                  id="ed-order"
                  type="number"
                  min={0}
                  value={editing.sortOrder}
                  onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) })}
                />
              </Field>
              <DialogFooter>
                <Button type="submit" disabled={save.isPending}>
                  Save
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

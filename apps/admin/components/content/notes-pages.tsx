"use client";

import type { ApiPage } from "@repo/types";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";
import { Input } from "@repo/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { toast } from "@repo/ui/components/sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorBox, Field } from "@/components/auth/field";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { api, apiPage, errorMessage } from "@/lib/api";
import { RichEditor } from "./rich-editor";
import {
  ExamSelect,
  fmtDate,
  Pager,
  StatusBadge,
  StatusFilter,
  useScopedExams,
  useSubjects,
  WorkflowButtons,
} from "./shared";

interface NoteRow {
  id: string;
  title: string;
  language: "en" | "hi";
  status: "draft" | "in_review" | "published";
  isFree: boolean;
  updatedAt: string;
  subject: { name: string };
  topic: { name: string } | null;
}
interface NoteDetail {
  id: string;
  examId: string;
  subjectId: string;
  topicId: string | null;
  title: string;
  language: "en" | "hi";
  bodyHtml: string;
  isFree: boolean;
  status: "draft" | "in_review" | "published";
  reviewNote: string | null;
}

export function NotesList() {
  const can = useCan("content.manage");
  const exams = useScopedExams();
  const [examId, setExamId] = useState("");
  const selected = examId || exams[0]?.id || "";
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const params = new URLSearchParams({ examId: selected, page: String(page) });
  if (status !== "all") params.set("status", status);
  const list = useQuery({
    queryKey: ["notes", params.toString()],
    queryFn: () => apiPage<NoteRow>(`/admin/content/notes?${params}`),
    enabled: can && !!selected,
    placeholderData: keepPreviousData,
  });
  if (!can) return <NoAccess />;
  const data = list.data as ApiPage<NoteRow> | undefined;
  return (
    <>
      <PageHeader
        title="Notes"
        description="Rich-text study notes, one per language."
        actions={
          <Button asChild>
            <Link href={`/content/notes/new?examId=${selected}`}>
              <Plus /> New note
            </Link>
          </Button>
        }
      />
      <div className="mb-4 flex gap-2">
        <ExamSelect
          value={selected}
          onChange={(v) => {
            setExamId(v);
            setPage(1);
          }}
        />
        <StatusFilter
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
        />
      </div>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead>Updated</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(data?.data ?? []).map((n) => (
              <TableRow key={n.id}>
                <TableCell>
                  <Link href={`/content/notes/${n.id}`} className="font-medium hover:underline">
                    {n.title}
                  </Link>{" "}
                  <Badge variant="outline">{n.language}</Badge>{" "}
                  {n.isFree ? <Badge variant="outline">free</Badge> : null}
                </TableCell>
                <TableCell className="text-sm">
                  {n.subject.name}
                  {n.topic ? ` · ${n.topic.name}` : ""}
                </TableCell>
                <TableCell className="text-sm">{fmtDate(n.updatedAt)}</TableCell>
                <TableCell>
                  <StatusBadge status={n.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {data ? (
        <Pager
          page={data.meta.page}
          totalPages={data.meta.totalPages}
          total={data.meta.total}
          onPage={setPage}
        />
      ) : null}
    </>
  );
}

export function NoteEditorPage({ id, examId }: { id?: string; examId?: string }) {
  const can = useCan("content.manage");
  const note = useQuery({
    queryKey: ["note", id],
    queryFn: () => api<NoteDetail>(`/admin/content/notes/${id}`),
    enabled: can && !!id,
  });
  if (!can) return <NoAccess />;
  if (id && !note.data)
    return note.isError ? (
      <ErrorBox message={errorMessage(note.error)} />
    ) : (
      <p className="text-sm text-muted-foreground">Loading…</p>
    );
  const initial: NoteDetail = note.data ?? {
    id: "",
    examId: examId ?? "",
    subjectId: "",
    topicId: null,
    title: "",
    language: "en",
    bodyHtml: "",
    isFree: false,
    status: "draft",
    reviewNote: null,
  };
  return <NoteForm key={`${initial.id}-${initial.status}`} initial={initial} />;
}

function NoteForm({ initial }: { initial: NoteDetail }) {
  const router = useRouter();
  const qc = useQueryClient();
  const exams = useScopedExams();
  const [n, setN] = useState(initial);
  const examId = n.examId || exams[0]?.id || "";
  const subjects = useSubjects(examId || undefined).data ?? [];
  const topics = subjects.find((s) => s.id === n.subjectId)?.topics ?? [];
  const locked = initial.status === "published";

  const save = useMutation({
    mutationFn: () => {
      const body = {
        subjectId: n.subjectId,
        topicId: n.topicId,
        title: n.title,
        language: n.language,
        bodyHtml: n.bodyHtml,
        isFree: n.isFree,
      };
      return initial.id
        ? api<NoteDetail>(`/admin/content/notes/${initial.id}`, { method: "PATCH", body })
        : api<NoteDetail>("/admin/content/notes", { body: { ...body, examId } });
    },
    onSuccess: (saved) => {
      toast.success("Note saved");
      void qc.invalidateQueries({ queryKey: ["note", saved.id] });
      if (!initial.id) router.replace(`/content/notes/${saved.id}`);
      else setN(saved);
    },
  });

  return (
    <>
      <PageHeader
        title={initial.id ? n.title || "Untitled note" : "New note"}
        actions={
          initial.id ? (
            <div className="flex items-center gap-3">
              <StatusBadge status={initial.status} />
              <WorkflowButtons
                kind="notes"
                id={initial.id}
                status={initial.status}
                onDone={() => void qc.invalidateQueries({ queryKey: ["note", initial.id] })}
              />
            </div>
          ) : null
        }
      />
      {initial.reviewNote ? <ErrorBox message={`Reviewer: ${initial.reviewNote}`} /> : null}
      {locked ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Published notes are read-only. Unpublish to edit.
        </p>
      ) : null}
      <Card>
        <CardContent className="grid gap-4 pt-6">
          <ErrorBox message={save.isError ? errorMessage(save.error) : null} />
          <fieldset disabled={locked} className="grid gap-4">
            <div className="grid gap-4 md:grid-cols-4">
              {!initial.id ? (
                <Field id="n-exam" label="Exam">
                  <ExamSelect
                    value={examId}
                    onChange={(v) => setN({ ...n, examId: v, subjectId: "", topicId: null })}
                  />
                </Field>
              ) : null}
              <Field id="n-subject" label="Subject">
                <Select
                  value={n.subjectId}
                  onValueChange={(v) => setN({ ...n, subjectId: v, topicId: null })}
                >
                  <SelectTrigger id="n-subject" className="w-full">
                    <SelectValue placeholder="Choose" />
                  </SelectTrigger>
                  <SelectContent>
                    {subjects.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field id="n-topic" label="Topic">
                <Select
                  value={n.topicId ?? "none"}
                  onValueChange={(v) => setN({ ...n, topicId: v === "none" ? null : v })}
                >
                  <SelectTrigger id="n-topic" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">—</SelectItem>
                    {topics.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field id="n-lang" label="Language">
                <Select
                  value={n.language}
                  onValueChange={(v) => setN({ ...n, language: v as "en" | "hi" })}
                >
                  <SelectTrigger id="n-lang" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en">English</SelectItem>
                    <SelectItem value="hi">Hindi</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <Field id="n-title" label="Title">
              <Input
                id="n-title"
                value={n.title}
                onChange={(e) => setN({ ...n, title: e.target.value })}
              />
            </Field>
            <RichEditor
              value={n.bodyHtml}
              onChange={(bodyHtml) => setN((cur) => ({ ...cur, bodyHtml }))}
              disabled={locked}
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={n.isFree}
                onChange={(e) => setN({ ...n, isFree: e.target.checked })}
              />{" "}
              Free note (public, indexable)
            </label>
            <Button
              className="justify-self-start"
              disabled={save.isPending || !n.subjectId || n.title.length < 3}
              onClick={() => save.mutate()}
            >
              Save
            </Button>
          </fieldset>
        </CardContent>
      </Card>
    </>
  );
}

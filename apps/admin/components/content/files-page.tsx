"use client";

import type { ApiPage } from "@repo/types";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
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
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { ErrorBox, Field } from "@/components/auth/field";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { api, ApiRequestError, apiPage, errorMessage } from "@/lib/api";
import { PUBLIC_API_URL } from "@/lib/config";
import {
  ExamSelect,
  Pager,
  StatusBadge,
  StatusFilter,
  useScopedExams,
  useSubjects,
  WorkflowButtons,
} from "./shared";

interface FileRow {
  id: string;
  title: string;
  language: "en" | "hi";
  sizeBytes: number;
  isFree: boolean;
  status: "draft" | "in_review" | "published";
  subject: { name: string } | null;
}

const mb = (b: number) => `${(b / 1024 / 1024).toFixed(1)} MB`;

export function FilesPage() {
  const can = useCan("content.manage");
  const qc = useQueryClient();
  const exams = useScopedExams();
  const [examId, setExamId] = useState("");
  const selected = examId || exams[0]?.id || "";
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [uploading, setUploading] = useState(false);
  const params = new URLSearchParams({ examId: selected, page: String(page) });
  if (status !== "all") params.set("status", status);
  const list = useQuery({
    queryKey: ["files", params.toString()],
    queryFn: () => apiPage<FileRow>(`/admin/content/files?${params}`),
    enabled: can && !!selected,
    placeholderData: keepPreviousData,
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: ["files"] });

  const preview = async (id: string) => {
    try {
      const { url } = await api<{ url: string }>(`/admin/content/files/${id}/url`);
      window.open(url, "_blank", "noopener");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  const remove = async (id: string) => {
    if (!confirm("Delete this PDF?")) return;
    try {
      await api(`/admin/content/files/${id}`, { method: "DELETE" });
      refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  if (!can) return <NoAccess />;
  const data = list.data as ApiPage<FileRow> | undefined;
  return (
    <>
      <PageHeader
        title="PDFs"
        description="Stored privately; students get short-lived links only when they're allowed to open them."
        actions={
          <Button disabled={!selected} onClick={() => setUploading(true)}>
            <Upload /> Upload PDF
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
              <TableHead>Size</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(data?.data ?? []).map((f) => (
              <TableRow key={f.id}>
                <TableCell>
                  <span className="font-medium">{f.title}</span>{" "}
                  <Badge variant="outline">{f.language}</Badge>{" "}
                  {f.isFree ? <Badge variant="outline">free</Badge> : null}
                </TableCell>
                <TableCell className="text-sm">{f.subject?.name ?? "—"}</TableCell>
                <TableCell className="text-sm">{mb(f.sizeBytes)}</TableCell>
                <TableCell>
                  <StatusBadge status={f.status} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-2">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Preview"
                      onClick={() => void preview(f.id)}
                    >
                      <Eye />
                    </Button>
                    <WorkflowButtons kind="files" id={f.id} status={f.status} onDone={refresh} />
                    {f.status !== "published" ? (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Delete"
                        onClick={() => void remove(f.id)}
                      >
                        <Trash2 />
                      </Button>
                    ) : null}
                  </div>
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
      {uploading ? (
        <UploadDialog
          examId={selected}
          onClose={() => setUploading(false)}
          onDone={() => {
            setUploading(false);
            refresh();
          }}
        />
      ) : null}
    </>
  );
}

function UploadDialog({
  examId,
  onClose,
  onDone,
}: {
  examId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const subjects = useSubjects(examId).data ?? [];
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState("en");
  const [subjectId, setSubjectId] = useState("none");
  const [isFree, setIsFree] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append("file", file);
    form.append("examId", examId);
    form.append("title", title);
    form.append("language", language);
    form.append("isFree", String(isFree));
    if (subjectId !== "none") form.append("subjectId", subjectId);
    try {
      const res = await fetch(`${PUBLIC_API_URL}/admin/content/files`, {
        method: "POST",
        body: form,
        credentials: "include",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: { code: string; message: string };
        } | null;
        throw new ApiRequestError(
          res.status,
          body?.error?.code ?? "UNKNOWN",
          body?.error?.message ?? "Upload failed",
        );
      }
      toast.success("PDF uploaded as draft");
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload PDF</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4">
          <ErrorBox message={error} />
          <Field id="f-title" label="Title">
            <Input id="f-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="f-lang" label="Language">
              <Select value={language} onValueChange={setLanguage}>
                <SelectTrigger id="f-lang" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="en">English</SelectItem>
                  <SelectItem value="hi">Hindi</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field id="f-subject" label="Subject">
              <Select value={subjectId} onValueChange={setSubjectId}>
                <SelectTrigger id="f-subject" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">—</SelectItem>
                  {subjects.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <input
            type="file"
            accept="application/pdf,.pdf"
            aria-label="PDF file"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="text-sm"
          />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={isFree} onChange={(e) => setIsFree(e.target.checked)} />{" "}
            Free download
          </label>
        </div>
        <DialogFooter>
          <Button disabled={!file || title.length < 3 || busy} onClick={() => void submit()}>
            {busy ? "Uploading…" : "Upload"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

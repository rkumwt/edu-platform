"use client";

import type { ExamContentDto, ExamFaq, ExamPatternRow } from "@repo/types";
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
import { Textarea } from "@repo/ui/components/textarea";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { ErrorBox, Field } from "@/components/auth/field";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { api, errorMessage } from "@/lib/api";
import { WEB_URL } from "@/lib/config";

interface ExamRow {
  id: string;
  slug: string;
  name: string;
  isActive: boolean;
}
type Content = ExamContentDto & { id: string; slug: string; name: string };

const emptyRow: ExamPatternRow = { label: "", labelHi: "", value: "", valueHi: "" };
const emptyFaq: ExamFaq = { q: "", qHi: "", a: "", aHi: "" };

/** Content → Exam pages: summary, pattern and FAQs shown on the public exam page. */
export function ExamPagesPage() {
  const can = useCan("content.manage");
  const exams = useQuery({
    queryKey: ["admin-exams"],
    queryFn: () => api<ExamRow[]>("/admin/exams"),
    enabled: can,
  });
  const [selected, setSelected] = useState<string | null>(null);
  if (!can) return <NoAccess />;
  const id = selected ?? exams.data?.[0]?.id ?? null;
  return (
    <>
      <PageHeader
        title="Exam pages"
        description="Summary, exam pattern and FAQs shown on each public exam page (both languages)."
      />
      <ErrorBox message={exams.isError ? errorMessage(exams.error) : null} />
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Exam">
        {(exams.data ?? []).map((e) => (
          <Button
            key={e.id}
            role="tab"
            aria-selected={e.id === id}
            variant={e.id === id ? "default" : "outline"}
            size="sm"
            onClick={() => setSelected(e.id)}
          >
            {e.name}
          </Button>
        ))}
      </div>
      {id ? <ExamContentEditor key={id} id={id} /> : null}
    </>
  );
}

function ExamContentEditor({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ["admin-exam-content", id],
    queryFn: () => api<Content>(`/admin/exams/${id}/content`),
  });
  if (q.isError) return <ErrorBox message={errorMessage(q.error)} />;
  if (!q.data) return <p className="text-sm text-muted-foreground">Loading…</p>;
  return <ContentForm initial={q.data} />;
}

function ContentForm({ initial }: { initial: Content }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<ExamContentDto>({
    summary: initial.summary ?? "",
    summaryHi: initial.summaryHi ?? "",
    pattern: initial.pattern,
    faqs: initial.faqs,
  });
  const save = useMutation({
    mutationFn: () =>
      api<Content>(`/admin/exams/${initial.id}/content`, { method: "PUT", body: form }),
    onSuccess: (c) => {
      qc.setQueryData(["admin-exam-content", initial.id], c);
      toast.success("Saved — the public page updates within 5 minutes");
    },
  });
  const setRow = (i: number, k: keyof ExamPatternRow, v: string) =>
    setForm({ ...form, pattern: form.pattern.map((r, j) => (j === i ? { ...r, [k]: v } : r)) });
  const setFaq = (i: number, k: keyof ExamFaq, v: string) =>
    setForm({ ...form, faqs: form.faqs.map((r, j) => (j === i ? { ...r, [k]: v } : r)) });

  return (
    <form
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <ErrorBox message={save.isError ? errorMessage(save.error) : null} />
      <Card>
        <CardHeader>
          <CardTitle>Summary</CardTitle>
          <CardDescription>
            Intro paragraph and search-result description (aim for 120–160 characters).{" "}
            <a
              href={`${WEB_URL}/en/exams/${initial.slug}`}
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              View page
            </a>
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <Field id="sum-en" label="English">
            <Textarea
              id="sum-en"
              rows={4}
              maxLength={1000}
              value={form.summary ?? ""}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
            />
          </Field>
          <Field id="sum-hi" label="Hindi">
            <Textarea
              id="sum-hi"
              rows={4}
              maxLength={1000}
              value={form.summaryHi ?? ""}
              onChange={(e) => setForm({ ...form, summaryHi: e.target.value })}
            />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Exam pattern</CardTitle>
          <CardDescription>
            Rows like &quot;Duration → 2 hours&quot;. The page adds a note to check the official
            notification.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          {form.pattern.map((r, i) => (
            <fieldset
              key={i}
              className="grid gap-2 rounded-md border p-3 md:grid-cols-[1fr_1fr_1fr_1fr_auto]"
            >
              <legend className="sr-only">Pattern row {i + 1}</legend>
              <Input
                aria-label={`Row ${i + 1} label (English)`}
                placeholder="Label"
                value={r.label}
                onChange={(e) => setRow(i, "label", e.target.value)}
              />
              <Input
                aria-label={`Row ${i + 1} label (Hindi)`}
                placeholder="लेबल"
                value={r.labelHi}
                onChange={(e) => setRow(i, "labelHi", e.target.value)}
              />
              <Input
                aria-label={`Row ${i + 1} value (English)`}
                placeholder="Value"
                value={r.value}
                onChange={(e) => setRow(i, "value", e.target.value)}
              />
              <Input
                aria-label={`Row ${i + 1} value (Hindi)`}
                placeholder="मान"
                value={r.valueHi}
                onChange={(e) => setRow(i, "valueHi", e.target.value)}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove row ${i + 1}`}
                onClick={() =>
                  setForm({ ...form, pattern: form.pattern.filter((_, j) => j !== i) })
                }
              >
                <Trash2 />
              </Button>
            </fieldset>
          ))}
          <Button
            type="button"
            variant="outline"
            className="justify-self-start"
            disabled={form.pattern.length >= 20}
            onClick={() => setForm({ ...form, pattern: [...form.pattern, emptyRow] })}
          >
            <Plus /> Add row
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>FAQs</CardTitle>
          <CardDescription>Shown on the page and as FAQ rich results in search.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          {form.faqs.map((f, i) => (
            <fieldset key={i} className="grid gap-2 rounded-md border p-3 md:grid-cols-2">
              <legend className="sr-only">FAQ {i + 1}</legend>
              <Input
                aria-label={`FAQ ${i + 1} question (English)`}
                placeholder="Question"
                value={f.q}
                onChange={(e) => setFaq(i, "q", e.target.value)}
              />
              <Input
                aria-label={`FAQ ${i + 1} question (Hindi)`}
                placeholder="प्रश्न"
                value={f.qHi}
                onChange={(e) => setFaq(i, "qHi", e.target.value)}
              />
              <Textarea
                aria-label={`FAQ ${i + 1} answer (English)`}
                placeholder="Answer"
                rows={3}
                value={f.a}
                onChange={(e) => setFaq(i, "a", e.target.value)}
              />
              <Textarea
                aria-label={`FAQ ${i + 1} answer (Hindi)`}
                placeholder="उत्तर"
                rows={3}
                value={f.aHi}
                onChange={(e) => setFaq(i, "aHi", e.target.value)}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="justify-self-start text-destructive"
                onClick={() => setForm({ ...form, faqs: form.faqs.filter((_, j) => j !== i) })}
              >
                <Trash2 /> Remove FAQ {i + 1}
              </Button>
            </fieldset>
          ))}
          <Button
            type="button"
            variant="outline"
            className="justify-self-start"
            disabled={form.faqs.length >= 20}
            onClick={() => setForm({ ...form, faqs: [...form.faqs, emptyFaq] })}
          >
            <Plus /> Add FAQ
          </Button>
        </CardContent>
      </Card>

      <Button type="submit" className="justify-self-start" disabled={save.isPending}>
        Save exam page
      </Button>
    </form>
  );
}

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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorBox, Field } from "@/components/auth/field";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { api, apiPage, errorMessage } from "@/lib/api";
import { ExamSelect, Pager, StatusBadge, StatusFilter, useScopedExams } from "./shared";

interface TestRow {
  id: string;
  title: string;
  durationMin: number;
  isFree: boolean;
  status: "draft" | "in_review" | "published";
  marksPerQuestion: number;
  negativeMarks: number;
  _count: { questions: number; attempts: number };
}

export function TestsPage() {
  const can = useCan("content.manage");
  const router = useRouter();
  const exams = useScopedExams();
  const [examId, setExamId] = useState("");
  const selected = examId || exams[0]?.id || "";
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    title: "",
    durationMin: 60,
    marksPerQuestion: 1,
    negativeMarks: 0.33,
    isFree: false,
  });

  const params = new URLSearchParams({ examId: selected, page: String(page), pageSize: "25" });
  if (status !== "all") params.set("status", status);
  const list = useQuery({
    queryKey: ["tests", params.toString()],
    queryFn: () => apiPage<TestRow>(`/admin/content/tests?${params}`),
    enabled: can && !!selected,
    placeholderData: keepPreviousData,
  });
  const create = useMutation({
    mutationFn: () =>
      api<{ id: string }>("/admin/content/tests", { body: { ...form, examId: selected } }),
    onSuccess: (t) => router.push(`/content/tests/${t.id}`),
  });

  if (!can) return <NoAccess />;
  const data = list.data as ApiPage<TestRow> | undefined;
  return (
    <>
      <PageHeader
        title="Tests"
        description="Build timed mock tests from published questions."
        actions={
          <Button disabled={!selected} onClick={() => setCreating(true)}>
            <Plus /> New test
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
              <TableHead>Test</TableHead>
              <TableHead>Questions</TableHead>
              <TableHead>Marking</TableHead>
              <TableHead>Attempts</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(data?.data ?? []).map((t) => (
              <TableRow key={t.id}>
                <TableCell>
                  <Link href={`/content/tests/${t.id}`} className="font-medium hover:underline">
                    {t.title}
                  </Link>{" "}
                  {t.isFree ? (
                    <Badge variant="outline">free</Badge>
                  ) : (
                    <Badge variant="secondary">premium</Badge>
                  )}
                  <p className="text-xs text-muted-foreground">{t.durationMin} min</p>
                </TableCell>
                <TableCell>{t._count.questions}</TableCell>
                <TableCell className="text-sm">
                  +{t.marksPerQuestion} / −{t.negativeMarks}
                </TableCell>
                <TableCell>{t._count.attempts}</TableCell>
                <TableCell>
                  <StatusBadge status={t.status} />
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

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New test</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate();
            }}
          >
            <ErrorBox message={create.isError ? errorMessage(create.error) : null} />
            <Field id="t-title" label="Title">
              <Input
                id="t-title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </Field>
            <div className="grid grid-cols-3 gap-3">
              <Field id="t-dur" label="Minutes">
                <Input
                  id="t-dur"
                  type="number"
                  min={1}
                  value={form.durationMin}
                  onChange={(e) => setForm({ ...form, durationMin: Number(e.target.value) })}
                />
              </Field>
              <Field id="t-plus" label="Marks / question">
                <Input
                  id="t-plus"
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.marksPerQuestion}
                  onChange={(e) => setForm({ ...form, marksPerQuestion: Number(e.target.value) })}
                />
              </Field>
              <Field id="t-minus" label="Negative / wrong">
                <Input
                  id="t-minus"
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.negativeMarks}
                  onChange={(e) => setForm({ ...form, negativeMarks: Number(e.target.value) })}
                />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.isFree}
                onChange={(e) => setForm({ ...form, isFree: e.target.checked })}
              />{" "}
              Free test (no subscription needed)
            </label>
            <DialogFooter>
              <Button type="submit" disabled={create.isPending || form.title.length < 3}>
                Create and add questions
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

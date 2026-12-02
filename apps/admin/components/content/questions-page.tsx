"use client";

import type { ApiPage } from "@repo/types";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Upload } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { apiPage } from "@/lib/api";
import { blankQuestion, QuestionEditor, type QuestionRow } from "./question-editor";
import {
  ExamSelect,
  Pager,
  StatusBadge,
  StatusFilter,
  useScopedExams,
  WorkflowButtons,
} from "./shared";

type Row = QuestionRow & {
  subject: { name: string };
  topic: { name: string } | null;
  _count: { tests: number };
};

export function QuestionsPage() {
  const can = useCan("content.manage");
  const exams = useScopedExams();
  const qc = useQueryClient();
  const [examId, setExamId] = useState("");
  const selected = examId || exams[0]?.id || "";
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<ReturnType<typeof blankQuestion> | null>(null);

  const params = new URLSearchParams({ examId: selected, page: String(page), pageSize: "25" });
  if (status !== "all") params.set("status", status);
  if (q) params.set("q", q);
  const list = useQuery({
    queryKey: ["questions", params.toString()],
    queryFn: () => apiPage<Row>(`/admin/content/questions?${params}`),
    enabled: can && !!selected,
    placeholderData: keepPreviousData,
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: ["questions"] });

  if (!can) return <NoAccess />;
  const data = list.data as ApiPage<Row> | undefined;
  return (
    <>
      <PageHeader
        title="Question bank"
        description="MCQs are drafts until a publisher approves them. Only published questions can go into live tests."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link href="/content/questions/import">
                <Upload /> Import CSV / Excel
              </Link>
            </Button>
            <Button disabled={!selected} onClick={() => setEditing(blankQuestion(selected))}>
              <Plus /> New question
            </Button>
          </div>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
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
        <Input
          className="w-64"
          placeholder="Search question text…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          aria-label="Search questions"
        />
      </div>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Question</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(data?.data ?? []).map((row) => (
              <TableRow key={row.id}>
                <TableCell className="max-w-md">
                  <button
                    className="text-left hover:underline"
                    onClick={() => setEditing(row)}
                    disabled={row.status === "published"}
                  >
                    <span className="line-clamp-2">{row.text}</span>
                  </button>
                  <div className="mt-1 flex gap-1">
                    <Badge variant="outline">{row.language}</Badge>
                    <Badge variant="outline">{row.difficulty}</Badge>
                    {row._count.tests ? (
                      <Badge variant="outline">in {row._count.tests} test(s)</Badge>
                    ) : null}
                  </div>
                  {row.reviewNote ? (
                    <p className="mt-1 text-xs text-destructive">Reviewer: {row.reviewNote}</p>
                  ) : null}
                </TableCell>
                <TableCell className="text-sm">
                  {row.subject.name}
                  {row.topic ? (
                    <span className="text-muted-foreground"> · {row.topic.name}</span>
                  ) : null}
                </TableCell>
                <TableCell>
                  <StatusBadge status={row.status} />
                </TableCell>
                <TableCell className="text-right">
                  <WorkflowButtons
                    kind="questions"
                    id={row.id}
                    status={row.status}
                    onDone={refresh}
                  />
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
      <QuestionEditor
        initial={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          refresh();
        }}
      />
    </>
  );
}

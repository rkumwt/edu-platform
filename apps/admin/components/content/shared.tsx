"use client";

import type { ContentStatus, WorkflowAction } from "@repo/types";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { toast } from "@repo/ui/components/sonner";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useAdminMe, useCan } from "@/hooks/use-admin";
import { useExams } from "@/hooks/use-lookups";
import { api, errorMessage } from "@/lib/api";

export interface SubjectTree {
  id: string;
  examId: string;
  name: string;
  nameHi: string;
  slug: string;
  sortOrder: number;
  topics: { id: string; name: string; nameHi: string; slug: string; sortOrder: number }[];
}

/** Exams this admin may work on (scope = all exams when examIds is null). */
export function useScopedExams() {
  const { data: me } = useAdminMe();
  const { data: exams = [] } = useExams();
  return exams.filter((e) => !me?.examIds || me.examIds.includes(e.id));
}

export function useSubjects(examId: string | undefined) {
  return useQuery({
    queryKey: ["subjects", examId],
    queryFn: () => api<SubjectTree[]>(`/admin/content/subjects?examId=${examId}`),
    enabled: !!examId,
  });
}

export function ExamSelect({
  value,
  onChange,
  allowAll = false,
}: {
  value: string;
  onChange: (id: string) => void;
  allowAll?: boolean;
}) {
  const exams = useScopedExams();
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-64" aria-label="Exam">
        <SelectValue placeholder="Choose exam" />
      </SelectTrigger>
      <SelectContent>
        {allowAll ? <SelectItem value="all">All my exams</SelectItem> : null}
        {exams.map((e) => (
          <SelectItem key={e.id} value={e.id}>
            {e.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const STATUS_STYLE: Record<ContentStatus, "outline" | "secondary" | "default"> = {
  draft: "outline",
  in_review: "secondary",
  published: "default",
};
export function StatusBadge({ status }: { status: ContentStatus }) {
  return <Badge variant={STATUS_STYLE[status]}>{status.replace("_", " ")}</Badge>;
}

/**
 * Shows only the actions this admin can take in the current status:
 * Content Manager → Submit; publisher → Publish / Send back / Unpublish.
 */
export function WorkflowButtons({
  kind,
  id,
  status,
  onDone,
}: {
  kind: "notes" | "files" | "questions" | "tests";
  id: string;
  status: ContentStatus;
  onDone: () => void;
}) {
  const canManage = useCan("content.manage");
  const canPublish = useCan("content.publish");
  const run = useMutation({
    mutationFn: (body: { action: WorkflowAction; note?: string }) =>
      api(`/admin/content/${kind}/${id}/workflow`, { body }),
    onSuccess: (_d, v) => {
      toast.success(
        {
          submit: "Sent for review",
          publish: "Published",
          reject: "Sent back to draft",
          unpublish: "Unpublished",
        }[v.action],
      );
      onDone();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  const reject = () => {
    const note = prompt("What should the author fix?");
    if (note?.trim()) run.mutate({ action: "reject", note });
  };
  return (
    <div className="flex flex-wrap gap-2">
      {status === "draft" && canManage ? (
        <Button
          size="sm"
          variant="outline"
          disabled={run.isPending}
          onClick={() => run.mutate({ action: "submit" })}
        >
          Submit for review
        </Button>
      ) : null}
      {status !== "published" && canPublish ? (
        <Button
          size="sm"
          disabled={run.isPending}
          onClick={() => run.mutate({ action: "publish" })}
        >
          Publish
        </Button>
      ) : null}
      {status === "in_review" && canPublish ? (
        <Button size="sm" variant="outline" disabled={run.isPending} onClick={reject}>
          Send back
        </Button>
      ) : null}
      {status === "published" && canPublish ? (
        <Button
          size="sm"
          variant="outline"
          disabled={run.isPending}
          onClick={() =>
            confirm("Unpublish? Students will no longer see it.") &&
            run.mutate({ action: "unpublish" })
          }
        >
          Unpublish
        </Button>
      ) : null}
    </div>
  );
}

export function StatusFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-40" aria-label="Status">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">Any status</SelectItem>
        <SelectItem value="draft">Draft</SelectItem>
        <SelectItem value="in_review">In review</SelectItem>
        <SelectItem value="published">Published</SelectItem>
      </SelectContent>
    </Select>
  );
}

export function Pager({
  page,
  totalPages,
  total,
  onPage,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPage: (p: number) => void;
}) {
  return (
    <div className="mt-4 flex items-center justify-end gap-2 text-sm text-muted-foreground">
      <span>{total} total</span>
      <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </Button>
      <span>
        Page {page} of {Math.max(totalPages, 1)}
      </span>
      <Button
        size="sm"
        variant="outline"
        disabled={page >= totalPages}
        onClick={() => onPage(page + 1)}
      >
        Next
      </Button>
    </div>
  );
}

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

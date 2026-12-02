"use client";

import { DIFFICULTIES, OPTION_KEYS, type OptionKey } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@repo/ui/components/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { toast } from "@repo/ui/components/sonner";
import { Textarea } from "@repo/ui/components/textarea";
import { useMutation } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { ErrorBox, Field } from "@/components/auth/field";
import { api, errorMessage } from "@/lib/api";
import { useSubjects } from "./shared";

export interface QuestionRow {
  id: string;
  examId: string;
  subjectId: string;
  topicId: string | null;
  language: "en" | "hi";
  text: string;
  options: { key: OptionKey; text: string }[];
  correctOption: OptionKey;
  explanation: string | null;
  difficulty: "easy" | "medium" | "hard";
  source: string | null;
  status: "draft" | "in_review" | "published";
  reviewNote?: string | null;
}

type Draft = Omit<QuestionRow, "id" | "status"> & { id?: string };

export function blankQuestion(examId: string): Draft {
  return {
    examId,
    subjectId: "",
    topicId: null,
    language: "en",
    text: "",
    options: OPTION_KEYS.slice(0, 4).map((key) => ({ key, text: "" })),
    correctOption: "A",
    explanation: null,
    difficulty: "medium",
    source: null,
  };
}

export function QuestionEditor({
  initial,
  onClose,
  onSaved,
}: {
  initial: Draft | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <Dialog open={!!initial} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{initial?.id ? "Edit question" : "New question"}</DialogTitle>
        </DialogHeader>
        {initial ? (
          <EditorForm key={initial.id ?? "new"} initial={initial} onSaved={onSaved} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function EditorForm({ initial, onSaved }: { initial: Draft; onSaved: () => void }) {
  const [q, setQ] = useState<Draft>(initial);
  const subjects = useSubjects(q.examId).data ?? [];
  const topics = subjects.find((s) => s.id === q.subjectId)?.topics ?? [];
  const save = useMutation({
    mutationFn: () => {
      const { id, examId, ...rest } = q;
      const body = { ...rest, explanation: rest.explanation || null, source: rest.source || null };
      return id
        ? api(`/admin/content/questions/${id}`, { method: "PATCH", body })
        : api("/admin/content/questions", { body: { ...body, examId } });
    },
    onSuccess: () => {
      toast.success("Question saved");
      onSaved();
    },
  });

  const setOption = (i: number, text: string) =>
    setQ({ ...q, options: q.options.map((o, j) => (j === i ? { ...o, text } : o)) });
  const addOption = () =>
    q.options.length < 5 &&
    setQ({ ...q, options: [...q.options, { key: OPTION_KEYS[q.options.length]!, text: "" }] });
  const removeOption = () => {
    if (q.options.length <= 2) return;
    const options = q.options.slice(0, -1);
    setQ({
      ...q,
      options,
      correctOption: options.some((o) => o.key === q.correctOption) ? q.correctOption : "A",
    });
  };

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <ErrorBox message={save.isError ? errorMessage(save.error) : null} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="q-subject" label="Subject">
          <Select
            value={q.subjectId}
            onValueChange={(subjectId) => setQ({ ...q, subjectId, topicId: null })}
          >
            <SelectTrigger id="q-subject" className="w-full">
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
        <Field id="q-topic" label="Topic (optional)">
          <Select
            value={q.topicId ?? "none"}
            onValueChange={(v) => setQ({ ...q, topicId: v === "none" ? null : v })}
            disabled={!q.subjectId}
          >
            <SelectTrigger id="q-topic" className="w-full">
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
        <Field id="q-lang" label="Language">
          <Select
            value={q.language}
            onValueChange={(v) => setQ({ ...q, language: v as "en" | "hi" })}
          >
            <SelectTrigger id="q-lang" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="en">English</SelectItem>
              <SelectItem value="hi">Hindi</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </div>
      <Field id="q-text" label="Question">
        <Textarea
          id="q-text"
          rows={3}
          value={q.text}
          onChange={(e) => setQ({ ...q, text: e.target.value })}
        />
      </Field>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Options (select the correct one)</legend>
        <RadioGroup
          value={q.correctOption}
          onValueChange={(v) => setQ({ ...q, correctOption: v as OptionKey })}
          className="grid gap-2"
        >
          {q.options.map((o, i) => (
            <div key={o.key} className="flex items-center gap-2">
              <RadioGroupItem
                value={o.key}
                id={`opt-${o.key}`}
                aria-label={`Option ${o.key} is correct`}
              />
              <Label htmlFor={`opt-text-${o.key}`} className="w-5 font-mono">
                {o.key}
              </Label>
              <Input
                id={`opt-text-${o.key}`}
                value={o.text}
                onChange={(e) => setOption(i, e.target.value)}
              />
            </div>
          ))}
        </RadioGroup>
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={q.options.length >= 5}
            onClick={addOption}
          >
            <Plus /> Option
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={q.options.length <= 2}
            onClick={removeOption}
          >
            <X /> Remove last
          </Button>
        </div>
      </fieldset>
      <Field id="q-expl" label="Explanation (shown after the test)">
        <Textarea
          id="q-expl"
          rows={2}
          value={q.explanation ?? ""}
          onChange={(e) => setQ({ ...q, explanation: e.target.value })}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="q-diff" label="Difficulty">
          <Select
            value={q.difficulty}
            onValueChange={(v) => setQ({ ...q, difficulty: v as Draft["difficulty"] })}
          >
            <SelectTrigger id="q-diff" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DIFFICULTIES.map((d) => (
                <SelectItem key={d} value={d}>
                  {d}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="q-source" label="Source (optional)">
          <Input
            id="q-source"
            placeholder="e.g. RPSC Programmer 2019"
            value={q.source ?? ""}
            onChange={(e) => setQ({ ...q, source: e.target.value })}
          />
        </Field>
      </div>
      <DialogFooter>
        <Button type="submit" disabled={save.isPending || !q.subjectId}>
          Save as draft
        </Button>
      </DialogFooter>
    </form>
  );
}

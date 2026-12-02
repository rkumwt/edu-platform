"use client";

import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { toast } from "@repo/ui/components/sonner";
import { Download } from "lucide-react";
import { useState } from "react";
import { ErrorBox } from "@/components/auth/field";
import { NoAccess, PageHeader } from "@/components/panel/shell";
import { useCan } from "@/hooks/use-admin";
import { ApiRequestError, errorMessage } from "@/lib/api";
import { PUBLIC_API_URL } from "@/lib/config";
import { ExamSelect, useScopedExams } from "./shared";

interface ImportResult {
  total: number;
  valid: number;
  imported: number;
  errors: { row: number; messages: string[] }[];
  preview: { text: string; correctOption: string; language: string }[];
}

/** Multipart upload (the JSON api() helper doesn't do FormData). */
async function upload(examId: string, file: File, dryRun: boolean): Promise<ImportResult> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(
    `${PUBLIC_API_URL}/admin/content/questions/import?examId=${examId}&dryRun=${dryRun}`,
    { method: "POST", body: form, credentials: "include" },
  );
  const body = (await res.json()) as {
    data?: ImportResult;
    error?: { code: string; message: string };
  };
  if (!res.ok || !body.data)
    throw new ApiRequestError(
      res.status,
      body.error?.code ?? "UNKNOWN",
      body.error?.message ?? "Import failed",
    );
  return body.data;
}

export function ImportPage() {
  const can = useCan("content.manage");
  const exams = useScopedExams();
  const [examId, setExamId] = useState("");
  const selected = examId || exams[0]?.id || "";
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const go = async (dryRun: boolean) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const r = await upload(selected, file, dryRun);
      setResult(r);
      if (!dryRun && r.imported) toast.success(`${r.imported} questions imported as drafts`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!can) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Import questions"
        description="Upload a .csv or .xlsx file. Everything is checked first; nothing is saved unless every row is valid."
      />
      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle>1. Prepare the file</CardTitle>
          <CardDescription>
            Columns: subject, topic, language, question, option_a … option_e, correct (A–E),
            explanation, difficulty, source. Subject/topic use the slug or English name.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <Button variant="outline" className="justify-self-start" asChild>
            <a href={`${PUBLIC_API_URL}/admin/content/questions/import-template`}>
              <Download /> Download template
            </a>
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <ExamSelect value={selected} onChange={setExamId} />
            <input
              type="file"
              accept=".csv,.xlsx"
              aria-label="Question file"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setResult(null);
              }}
              className="text-sm"
            />
          </div>
          <ErrorBox message={error} />
          <div className="flex gap-2">
            <Button variant="outline" disabled={!file || busy} onClick={() => void go(true)}>
              Check file
            </Button>
            <Button
              disabled={!file || busy || !result || result.errors.length > 0 || result.imported > 0}
              onClick={() => void go(false)}
            >
              Import {result?.valid ?? ""} questions
            </Button>
          </div>
          {result ? (
            <div className="grid gap-3 text-sm">
              <p>
                {result.total} rows · {result.valid} valid · {result.errors.length} with problems
                {result.imported ? ` · ${result.imported} imported` : ""}
              </p>
              {result.errors.length ? (
                <ul className="max-h-72 overflow-auto rounded-md border border-destructive/40 p-3">
                  {result.errors.map((e) => (
                    <li key={e.row} className="py-1">
                      <b>Row {e.row}:</b> {e.messages.join("; ")}
                    </li>
                  ))}
                </ul>
              ) : (
                <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
                  {result.preview.map((p, i) => (
                    <li key={i}>
                      {p.text} <span className="font-mono">({p.correctOption})</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}

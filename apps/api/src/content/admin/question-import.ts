import { parse } from "csv-parse/sync";
import ExcelJS from "exceljs";
import { OPTION_KEYS, questionInputSchema } from "@repo/types";
import { type z } from "zod";

export const IMPORT_COLUMNS = [
  "subject",
  "topic",
  "language",
  "question",
  "option_a",
  "option_b",
  "option_c",
  "option_d",
  "option_e",
  "correct",
  "explanation",
  "difficulty",
  "source",
] as const;
export const IMPORT_MAX_ROWS = 2000;
export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;

export type RawRow = Partial<Record<(typeof IMPORT_COLUMNS)[number], string>>;
export type ImportedQuestion = z.output<typeof questionInputSchema>;

export interface RowError {
  /** 1-based spreadsheet row number (header = row 1). */
  row: number;
  messages: string[];
}

export const IMPORT_TEMPLATE_CSV =
  IMPORT_COLUMNS.join(",") +
  "\n" +
  'data-structures,stacks-queues,en,"Which data structure follows FIFO?",Stack,Queue,Tree,Graph,,B,"A queue removes the oldest element first.",easy,"RPSC Programmer 2019"\n';

/** Reads a .csv or .xlsx upload into header-keyed rows. */
export async function readRows(buffer: Buffer, filename: string): Promise<RawRow[]> {
  const lower = filename.toLowerCase();
  let rows: Record<string, string>[];
  if (lower.endsWith(".csv")) {
    rows = parse(buffer, {
      columns: (h: string[]) => h.map(normalizeHeader),
      skip_empty_lines: true,
      trim: true,
      bom: true,
      relax_column_count: true,
    });
  } else if (lower.endsWith(".xlsx")) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    const sheet = wb.worksheets[0];
    if (!sheet) return [];
    const headers: string[] = [];
    sheet
      .getRow(1)
      .eachCell((cell, col) => (headers[col] = normalizeHeader(String(cell.text ?? ""))));
    rows = [];
    for (let r = 2; r <= sheet.rowCount; r++) {
      const row = sheet.getRow(r);
      const obj: Record<string, string> = {};
      headers.forEach((h, col) => {
        if (h) obj[h] = String(row.getCell(col).text ?? "").trim();
      });
      if (Object.values(obj).some(Boolean)) rows.push(obj);
    }
  } else {
    throw new Error("UNSUPPORTED_FILE");
  }
  return rows as RawRow[];
}

function normalizeHeader(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

/**
 * Turns raw rows into validated question inputs. Subject/topic are given by
 * slug (or exact English name) within the chosen exam. Returns every row's
 * problems so the admin can fix the file in one go.
 */
export function validateRows(
  rows: RawRow[],
  ctx: {
    examId: string;
    subjects: {
      id: string;
      slug: string;
      name: string;
      topics: { id: string; slug: string; name: string }[];
    }[];
  },
): { questions: ImportedQuestion[]; errors: RowError[] } {
  const questions: ImportedQuestion[] = [];
  const errors: RowError[] = [];
  const find = <T extends { slug: string; name: string }>(list: T[], v?: string) =>
    v
      ? list.find((x) => x.slug === v.toLowerCase() || x.name.toLowerCase() === v.toLowerCase())
      : undefined;

  rows.forEach((raw, i) => {
    const row = i + 2;
    const messages: string[] = [];
    const subject = find(ctx.subjects, raw.subject);
    if (!subject) messages.push(`Unknown subject "${raw.subject ?? ""}"`);
    const topic = subject && raw.topic ? find(subject.topics, raw.topic) : undefined;
    if (subject && raw.topic && !topic)
      messages.push(`Unknown topic "${raw.topic}" in ${subject.slug}`);

    const options = OPTION_KEYS.map((key) => ({
      key,
      text: raw[`option_${key.toLowerCase()}` as keyof RawRow] ?? "",
    })).filter((o) => o.text);
    const parsed = questionInputSchema.safeParse({
      examId: ctx.examId,
      subjectId: subject?.id ?? "00000000-0000-7000-8000-000000000000",
      topicId: topic?.id ?? null,
      language: (raw.language || "en").toLowerCase(),
      text: raw.question ?? "",
      options,
      correctOption: (raw.correct ?? "").toUpperCase(),
      explanation: raw.explanation || null,
      difficulty: (raw.difficulty || "medium").toLowerCase(),
      source: raw.source || null,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues)
        messages.push(`${issue.path.join(".") || "row"}: ${issue.message}`);
    }
    if (messages.length) errors.push({ row, messages });
    else if (parsed.success) questions.push(parsed.data);
  });
  return { questions, errors };
}

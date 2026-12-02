import type { ExamFaq, ExamPatternRow } from "@repo/types";
/** Shapes returned by the public content / tests endpoints (web-side view). */
export interface ExamOverview {
  id: string;
  slug: string;
  name: string;
  nameHi: string;
  subjects: {
    id: string;
    slug: string;
    name: string;
    nameHi: string;
    topics: { id: string; name: string; nameHi: string }[];
  }[];
  counts: { notes: number; files: number; tests: number };
  summary: string | null;
  summaryHi: string | null;
  pattern: ExamPatternRow[];
  faqs: ExamFaq[];
}
export interface NoteListItem {
  id: string;
  title: string;
  language: "en" | "hi";
  isFree: boolean;
  locked: boolean;
  subject: { id: string; name: string; nameHi: string };
  topic: { id: string; name: string; nameHi: string } | null;
}
export interface NoteDetail {
  id: string;
  title: string;
  language: "en" | "hi";
  isFree: boolean;
  bodyHtml: string;
  exam: { slug: string; name: string; nameHi: string };
  subject: { name: string; nameHi: string };
  topic: { name: string; nameHi: string } | null;
  updatedAt: string;
}
export interface FileListItem {
  id: string;
  title: string;
  language: "en" | "hi";
  isFree: boolean;
  locked: boolean;
  sizeBytes: number;
  subject: { name: string; nameHi: string } | null;
}
export interface TestListItem {
  id: string;
  title: string;
  description: string | null;
  exam: { slug: string; name: string; nameHi: string };
  durationMin: number;
  questionCount: number;
  marksPerQuestion: number;
  negativeMarks: number;
  isFree: boolean;
  availableFrom: string | null;
  availableUntil: string | null;
  locked: boolean;
  my: {
    attempts: number;
    inProgressAttemptId: string | null;
    lastSubmittedAttemptId: string | null;
    bestScore: number | null;
  } | null;
}
export interface MyAttempt {
  id: string;
  testId: string;
  testTitle: string;
  attemptNo: number;
  isRanked: boolean;
  status: "in_progress" | "submitted";
  score: number | null;
  maxScore: number | null;
  startedAt: string;
  submittedAt: string | null;
}

export const localName = (o: { name: string; nameHi: string }, locale: string) =>
  locale === "hi" ? o.nameHi : o.name;

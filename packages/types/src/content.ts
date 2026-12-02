import { z } from "zod";
import { languageSchema } from "./common.js";

/** Lifecycle for notes, files, questions and tests. */
export const CONTENT_STATUSES = ["draft", "in_review", "published"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];
export const contentStatusSchema = z.enum(CONTENT_STATUSES);

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Workflow actions. submit = content.manage; the others need content.publish. */
export const WORKFLOW_ACTIONS = ["submit", "publish", "reject", "unpublish"] as const;
export type WorkflowAction = (typeof WORKFLOW_ACTIONS)[number];
export const workflowActionSchema = z.object({
  action: z.enum(WORKFLOW_ACTIONS),
  /** Required when rejecting: tells the author what to fix. */
  note: z.string().trim().max(1000).optional(),
});

const slug = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: "Use lowercase letters, numbers and hyphens" })
  .max(80);
const nameEn = z.string().trim().min(2).max(120);
const nameHi = z.string().trim().min(1).max(120);

export const subjectInputSchema = z.object({
  examId: z.uuid(),
  name: nameEn,
  nameHi,
  slug,
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(0),
});
export const subjectUpdateSchema = subjectInputSchema.omit({ examId: true }).partial();

export const topicInputSchema = z.object({
  subjectId: z.uuid(),
  name: nameEn,
  nameHi,
  slug,
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(0),
});
export const topicUpdateSchema = topicInputSchema.omit({ subjectId: true }).partial();

export const noteInputSchema = z.object({
  examId: z.uuid(),
  subjectId: z.uuid(),
  topicId: z.uuid().nullable().default(null),
  title: z.string().trim().min(3).max(200),
  language: languageSchema,
  /** HTML from the editor; sanitised on the server. */
  bodyHtml: z.string().max(500_000),
  isFree: z.boolean().default(false),
});
export const noteUpdateSchema = noteInputSchema.omit({ examId: true }).partial();

export const fileMetaSchema = z.object({
  examId: z.uuid(),
  subjectId: z.uuid().nullable().default(null),
  topicId: z.uuid().nullable().default(null),
  title: z.string().trim().min(3).max(200),
  language: languageSchema,
  isFree: z.coerce.boolean().default(false),
});
export const fileUpdateSchema = fileMetaSchema.omit({ examId: true }).partial();
export const PDF_MAX_BYTES = 25 * 1024 * 1024;

export const OPTION_KEYS = ["A", "B", "C", "D", "E"] as const;
export type OptionKey = (typeof OPTION_KEYS)[number];

export const questionOptionSchema = z.object({
  key: z.enum(OPTION_KEYS),
  text: z.string().trim().min(1).max(2000),
});

export const questionInputSchema = z
  .object({
    examId: z.uuid(),
    subjectId: z.uuid(),
    topicId: z.uuid().nullable().default(null),
    language: languageSchema,
    text: z.string().trim().min(5).max(5000),
    options: z.array(questionOptionSchema).min(2).max(5),
    correctOption: z.enum(OPTION_KEYS),
    explanation: z.string().trim().max(5000).nullable().default(null),
    difficulty: z.enum(DIFFICULTIES).default("medium"),
    source: z.string().trim().max(120).nullable().default(null),
  })
  .superRefine((q, ctx) => validateOptions(q, ctx));

export const questionUpdateSchema = z
  .object({
    subjectId: z.uuid(),
    topicId: z.uuid().nullable(),
    language: languageSchema,
    text: z.string().trim().min(5).max(5000),
    options: z.array(questionOptionSchema).min(2).max(5),
    correctOption: z.enum(OPTION_KEYS),
    explanation: z.string().trim().max(5000).nullable(),
    difficulty: z.enum(DIFFICULTIES),
    source: z.string().trim().max(120).nullable(),
  })
  .partial()
  .superRefine((q, ctx) => {
    if (q.options || q.correctOption) {
      if (!q.options || !q.correctOption) {
        ctx.addIssue({
          code: "custom",
          path: ["options"],
          message: "Send options and correctOption together",
        });
        return;
      }
      validateOptions({ options: q.options, correctOption: q.correctOption }, ctx);
    }
  });

/** Options must be A, B, C… in order with no gaps, and the answer must be one of them. */
function validateOptions(
  q: { options: { key: OptionKey }[]; correctOption: OptionKey },
  ctx: z.RefinementCtx,
) {
  const keys = q.options.map((o) => o.key);
  const expected = OPTION_KEYS.slice(0, keys.length);
  if (keys.join() !== expected.join()) {
    ctx.addIssue({
      code: "custom",
      path: ["options"],
      message: `Options must be ${expected.join(", ")} in order`,
    });
  }
  if (!keys.includes(q.correctOption)) {
    ctx.addIssue({
      code: "custom",
      path: ["correctOption"],
      message: "The correct option must be one of the options",
    });
  }
}

const marks = z.coerce.number().min(0).max(100);
export const testInputSchema = z
  .object({
    examId: z.uuid(),
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().max(2000).nullable().default(null),
    durationMin: z.coerce.number().int().min(1).max(600),
    marksPerQuestion: marks.default(1),
    /** e.g. 0.33 for RPSC-style negative marking. */
    negativeMarks: marks.default(0),
    isFree: z.boolean().default(false),
    availableFrom: z.iso.datetime().nullable().default(null),
    availableUntil: z.iso.datetime().nullable().default(null),
  })
  .refine((t) => !t.availableFrom || !t.availableUntil || t.availableFrom < t.availableUntil, {
    path: ["availableUntil"],
    message: "Must be after the start",
  });
export const testUpdateSchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().max(2000).nullable(),
    durationMin: z.coerce.number().int().min(1).max(600),
    marksPerQuestion: marks,
    negativeMarks: marks,
    isFree: z.boolean(),
    availableFrom: z.iso.datetime().nullable(),
    availableUntil: z.iso.datetime().nullable(),
  })
  .partial();
/** Full ordered list of question ids (replaces the test's questions). */
export const testQuestionsSchema = z.object({ questionIds: z.array(z.uuid()).max(500) });

export const contentListQuerySchema = z.object({
  examId: z.uuid().optional(),
  subjectId: z.uuid().optional(),
  topicId: z.uuid().optional(),
  status: contentStatusSchema.optional(),
  language: languageSchema.optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  q: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

// ---------------------------------------------------------------- student side

/** Answers map: questionId → chosen option (null = cleared). */
export const attemptAnswersSchema = z.object({
  answers: z.record(z.uuid(), z.enum(OPTION_KEYS).nullable()),
});

export interface AttemptQuestionDto {
  id: string;
  position: number;
  text: string;
  options: { key: OptionKey; text: string }[];
  language: "en" | "hi";
}

export interface AttemptDto {
  id: string;
  testId: string;
  testTitle: string;
  attemptNo: number;
  isRanked: boolean;
  status: "in_progress" | "submitted";
  startedAt: string;
  deadlineAt: string;
  /** Server time when this was generated, so the client timer can correct its clock. */
  serverNow: string;
  questions: AttemptQuestionDto[];
  answers: Record<string, OptionKey | null>;
  marksPerQuestion: number;
  negativeMarks: number;
}

export interface AttemptResultDto {
  attemptId: string;
  testId: string;
  testTitle: string;
  attemptNo: number;
  isRanked: boolean;
  autoSubmitted: boolean;
  score: number;
  maxScore: number;
  correct: number;
  wrong: number;
  unanswered: number;
  timeTakenSec: number;
  submittedAt: string;
  /** Present for ranked attempts. */
  rank: { rank: number; total: number; percentile: number } | null;
  questions: (AttemptQuestionDto & {
    correctOption: OptionKey;
    chosen: OptionKey | null;
    explanation: string | null;
    isCorrect: boolean;
  })[];
}

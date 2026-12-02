import { z } from "zod";
import { emailSchema } from "./auth.js";

// ---- Exam marketing content (edited in admin, shown on /exams/[slug]) ----

const short = z.string().trim().min(1).max(200);
const long = z.string().trim().min(1).max(2000);

export const examPatternRowSchema = z.object({
  label: short,
  labelHi: short,
  value: short,
  valueHi: short,
});
export type ExamPatternRow = z.infer<typeof examPatternRowSchema>;

export const examFaqSchema = z.object({ q: short, qHi: short, a: long, aHi: long });
export type ExamFaq = z.infer<typeof examFaqSchema>;

export const updateExamContentSchema = z.object({
  summary: z.string().trim().max(1000).nullable(),
  summaryHi: z.string().trim().max(1000).nullable(),
  pattern: z.array(examPatternRowSchema).max(20),
  faqs: z.array(examFaqSchema).max(20),
});
export type UpdateExamContentInput = z.infer<typeof updateExamContentSchema>;

/** Exam marketing fields, as stored (JSON columns parsed defensively). */
export interface ExamContentDto {
  summary: string | null;
  summaryHi: string | null;
  pattern: ExamPatternRow[];
  faqs: ExamFaq[];
}

/** Parses a JSON column; drops malformed rows instead of failing the page. */
export function parseRows<T>(schema: z.ZodType<T>, value: unknown): T[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    const r = schema.safeParse(row);
    return r.success ? [r.data] : [];
  });
}

// ---- Contact form ----

export const CONTACT_TOPICS = ["general", "payment", "technical", "content", "other"] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];

export const contactSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: emailSchema,
  phone: z
    .string()
    .trim()
    .regex(/^[+\d][\d\s-]{6,18}$/)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  topic: z.enum(CONTACT_TOPICS),
  message: z.string().trim().min(10).max(2000),
  /** Honeypot: hidden from people, bots fill it. Must stay empty. */
  website: z.string().max(200).optional(),
});
export type ContactInput = z.infer<typeof contactSchema>;

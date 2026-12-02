import { type OptionKey } from "@repo/types";

export interface ScoreInput {
  /** questionId → correct option, for every question in the test */
  answerKey: Record<string, OptionKey>;
  /** questionId → chosen option (missing/null = unanswered) */
  answers: Record<string, OptionKey | null | undefined>;
  marksPerQuestion: number;
  negativeMarks: number;
}

export interface ScoreResult {
  score: number;
  maxScore: number;
  correct: number;
  wrong: number;
  unanswered: number;
}

/**
 * Score = correct × marks − wrong × negative. Done in integer hundredths so
 * 0.33-mark deductions don't accumulate float error (3 × 0.33 must be 0.99).
 * Answers for questions not in the test are ignored.
 */
export function scoreAttempt(input: ScoreInput): ScoreResult {
  const plus = Math.round(input.marksPerQuestion * 100);
  const minus = Math.round(input.negativeMarks * 100);
  let correct = 0;
  let wrong = 0;
  let unanswered = 0;
  for (const [questionId, key] of Object.entries(input.answerKey)) {
    const chosen = input.answers[questionId];
    if (!chosen) unanswered++;
    else if (chosen === key) correct++;
    else wrong++;
  }
  const total = Object.keys(input.answerKey).length;
  return {
    score: (correct * plus - wrong * minus) / 100,
    maxScore: (total * plus) / 100,
    correct,
    wrong,
    unanswered,
  };
}

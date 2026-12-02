import { describe, expect, it } from "vitest";
import { questionInputSchema, questionUpdateSchema, testInputSchema } from "./content.js";

const q = {
  examId: "019b0000-0000-7000-8000-000000000001",
  subjectId: "019b0000-0000-7000-8000-000000000002",
  language: "en",
  text: "Which data structure is FIFO?",
  options: [
    { key: "A", text: "Stack" },
    { key: "B", text: "Queue" },
    { key: "C", text: "Tree" },
    { key: "D", text: "Graph" },
  ],
  correctOption: "B",
};

describe("question schema", () => {
  it("accepts a valid MCQ with defaults", () => {
    const parsed = questionInputSchema.parse(q);
    expect(parsed).toMatchObject({ difficulty: "medium", topicId: null, explanation: null });
  });

  it("requires options A.. in order and a valid answer", () => {
    expect(
      questionInputSchema.safeParse({ ...q, options: [q.options[1], q.options[0]] }).success,
    ).toBe(false);
    expect(questionInputSchema.safeParse({ ...q, correctOption: "E" }).success).toBe(false);
    expect(questionInputSchema.safeParse({ ...q, options: q.options.slice(0, 1) }).success).toBe(
      false,
    );
  });

  it("partial updates must send options and answer together", () => {
    expect(questionUpdateSchema.safeParse({ text: "Updated question text" }).success).toBe(true);
    expect(questionUpdateSchema.safeParse({ correctOption: "A" }).success).toBe(false);
  });
});

describe("test schema", () => {
  it("validates the availability window", () => {
    const base = { examId: q.examId, title: "Mock 1", durationMin: 60 };
    expect(testInputSchema.safeParse(base).success).toBe(true);
    expect(
      testInputSchema.safeParse({
        ...base,
        availableFrom: "2026-12-10T00:00:00Z",
        availableUntil: "2026-12-01T00:00:00Z",
      }).success,
    ).toBe(false);
  });
});

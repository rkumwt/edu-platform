import { scoreAttempt } from "./scoring.js";

const key = { q1: "A", q2: "B", q3: "C", q4: "D" } as const;

describe("scoreAttempt", () => {
  it("counts correct, wrong and unanswered with negative marking", () => {
    expect(
      scoreAttempt({
        answerKey: key,
        answers: { q1: "A", q2: "A", q3: null },
        marksPerQuestion: 1,
        negativeMarks: 0.33,
      }),
    ).toEqual({
      score: 0.67,
      maxScore: 4,
      correct: 1,
      wrong: 1,
      unanswered: 2,
    });
  });

  it("has no float drift on repeated deductions", () => {
    const r = scoreAttempt({
      answerKey: key,
      answers: { q1: "B", q2: "A", q3: "A" },
      marksPerQuestion: 2,
      negativeMarks: 0.33,
    });
    expect(r.score).toBe(-0.99);
  });

  it("can go negative, and ignores answers to unknown questions", () => {
    const r = scoreAttempt({
      answerKey: { q1: "A" },
      answers: { q1: "B", other: "A" },
      marksPerQuestion: 1,
      negativeMarks: 0.5,
    });
    expect(r).toMatchObject({ score: -0.5, correct: 0, wrong: 1, unanswered: 0 });
  });

  it("full marks", () => {
    expect(
      scoreAttempt({
        answerKey: key,
        answers: { ...key },
        marksPerQuestion: 1,
        negativeMarks: 0.25,
      }).score,
    ).toBe(4);
  });
});

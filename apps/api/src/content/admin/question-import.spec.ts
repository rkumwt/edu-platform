import ExcelJS from "exceljs";
import { IMPORT_TEMPLATE_CSV, readRows, validateRows } from "./question-import.js";

const ctx = {
  examId: "019b0000-0000-7000-8000-00000000000e",
  subjects: [
    {
      id: "019b0000-0000-7000-8000-000000000051",
      slug: "data-structures",
      name: "Data Structures",
      topics: [
        {
          id: "019b0000-0000-7000-8000-000000000071",
          slug: "stacks-queues",
          name: "Stacks & Queues",
        },
      ],
    },
  ],
};

describe("question import", () => {
  it("parses the CSV template into a valid question", async () => {
    const rows = await readRows(Buffer.from(IMPORT_TEMPLATE_CSV), "q.csv");
    const { questions, errors } = validateRows(rows, ctx);
    expect(errors).toEqual([]);
    expect(questions[0]).toMatchObject({
      subjectId: ctx.subjects[0]!.id,
      topicId: ctx.subjects[0]!.topics[0]!.id,
      correctOption: "B",
      difficulty: "easy",
      options: [{ key: "A" }, { key: "B" }, { key: "C" }, { key: "D" }],
    });
  });

  it("reports every problem with its spreadsheet row number", async () => {
    const csv =
      "Subject,Topic,Question,Option A,Option B,Correct\nnope,,Hm?,x,y,A\ndata-structures,missing-topic,What is a heap really?,a,b,C\n";
    const { questions, errors } = validateRows(await readRows(Buffer.from(csv), "q.csv"), ctx);
    expect(questions).toHaveLength(0);
    expect(errors[0]!.row).toBe(2);
    expect(errors[0]!.messages.join(" ")).toMatch(/Unknown subject "nope"/);
    expect(errors[0]!.messages.join(" ")).toMatch(/text/);
    expect(errors[1]!.row).toBe(3);
    expect(errors[1]!.messages.join(" ")).toMatch(/Unknown topic "missing-topic"/);
    expect(errors[1]!.messages.join(" ")).toMatch(/correctOption/);
  });

  it("reads .xlsx files and matches subjects by name too", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Questions");
    ws.addRow(["subject", "language", "question", "option_a", "option_b", "option_c", "correct"]);
    ws.addRow([
      "Data Structures",
      "hi",
      "स्टैक किस सिद्धांत पर काम करता है?",
      "LIFO",
      "FIFO",
      "LILO",
      "a",
    ]);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const { questions, errors } = validateRows(await readRows(buf, "q.xlsx"), ctx);
    expect(errors).toEqual([]);
    expect(questions[0]).toMatchObject({ language: "hi", correctOption: "A", topicId: null });
  });

  it("rejects other file types", async () => {
    await expect(readRows(Buffer.from("x"), "q.pdf")).rejects.toThrow("UNSUPPORTED_FILE");
  });
});

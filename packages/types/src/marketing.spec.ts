import { describe, expect, it } from "vitest";
import { contactSchema, examFaqSchema, parseRows } from "./marketing.js";

describe("contactSchema", () => {
  const ok = {
    name: "Asha Verma",
    email: "Asha@Example.com",
    topic: "payment",
    message: "My payment went through but no plan.",
  };
  it("accepts a normal message and normalises the email", () => {
    const r = contactSchema.parse({ ...ok, phone: "" });
    expect(r.email).toBe("asha@example.com");
    expect(r.phone).toBeUndefined();
  });
  it("rejects short messages, unknown topics and bad phones", () => {
    expect(contactSchema.safeParse({ ...ok, message: "hi" }).success).toBe(false);
    expect(contactSchema.safeParse({ ...ok, topic: "sales" }).success).toBe(false);
    expect(contactSchema.safeParse({ ...ok, phone: "call me" }).success).toBe(false);
    expect(contactSchema.safeParse({ ...ok, phone: "+91 98290 12345" }).success).toBe(true);
  });
});

describe("parseRows", () => {
  it("keeps valid rows and drops malformed ones", () => {
    const good = { q: "Q?", qHi: "प्र?", a: "A", aHi: "उ" };
    expect(parseRows(examFaqSchema, [good, { q: 1 }, null])).toEqual([good]);
    expect(parseRows(examFaqSchema, "nope")).toEqual([]);
  });
});

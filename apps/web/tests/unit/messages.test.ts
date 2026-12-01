import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import hi from "@/messages/hi.json";

function keys(obj: object, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === "object" ? keys(v as object, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

function placeholders(s: string): string[] {
  return [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();
}

describe("translations", () => {
  it("Hindi has exactly the English keys", () => {
    expect(keys(hi).sort()).toEqual(keys(en).sort());
  });

  it("uses the same {placeholders} in both languages", () => {
    const flat = (o: object) =>
      Object.fromEntries(
        keys(o).map((k) => [
          k,
          k.split(".").reduce<unknown>((a, p) => (a as Record<string, unknown>)[p], o),
        ]),
      );
    const e = flat(en);
    const h = flat(hi);
    for (const k of Object.keys(e))
      expect(placeholders(String(h[k])), k).toEqual(placeholders(String(e[k])));
  });

  it("has a translated message for every API error code the UI expects", () => {
    for (const code of [
      "INVALID_CREDENTIALS",
      "EMAIL_TAKEN",
      "RATE_LIMITED",
      "GOOGLE_IN_USE",
      "USERNAME_TAKEN",
    ]) {
      expect(Object.keys(en.Errors)).toContain(code);
    }
  });
});

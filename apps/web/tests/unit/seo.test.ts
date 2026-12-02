import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "@/app/robots";
import { pageMetadata } from "@/lib/metadata";

afterEach(() => vi.unstubAllEnvs());

describe("robots.txt", () => {
  it("blocks everything outside production", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
    expect(robots().rules).toEqual([{ userAgent: "*", disallow: "/" }]);
  });

  it("in production allows the public site and blocks private areas in both locales", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://example.in");
    const [rule] = robots().rules as { allow: string; disallow: string[] }[];
    expect(rule!.allow).toBe("/");
    expect(rule!.disallow).toEqual(
      expect.arrayContaining(["/en/dashboard", "/hi/checkout", "/*/attempts/", "/*/login"]),
    );
    // Public pages and profiles (noindex must stay visible to crawlers) aren't blocked.
    expect(rule!.disallow.some((d) => /exams|leaderboard|\/u\b|privacy/.test(d))).toBe(false);
  });
});

describe("pageMetadata", () => {
  it("sets canonical, hreflang, description and Open Graph per locale", () => {
    const m = pageMetadata("hi", "/exams", "परीक्षाएँ", { description: "विवरण" });
    expect(m.alternates).toEqual({
      canonical: "/hi/exams",
      languages: { "en-IN": "/en/exams", "hi-IN": "/hi/exams", "x-default": "/en/exams" },
    });
    expect(m.description).toBe("विवरण");
    expect(m.openGraph).toEqual(
      expect.objectContaining({ url: "/hi/exams", locale: "hi_IN", title: "परीक्षाएँ" }),
    );
    expect(m.robots).toBeUndefined();
  });

  it("home has no trailing path and private pages are noindex", () => {
    expect(pageMetadata("en", "/", "Home").alternates?.canonical).toBe("/en");
    expect(pageMetadata("en", "/settings", "S", { index: false }).robots).toEqual({
      index: false,
      follow: false,
    });
  });
});

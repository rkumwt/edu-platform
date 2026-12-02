import { describe, expect, it } from "vitest";
import { decideAccess, splitLocale } from "@/lib/route-access";
import { safeNext } from "@/lib/safe-path";

const none = { access: false, sessionHint: false };

describe("decideAccess", () => {
  it("sends signed-out visitors of protected pages to login, keeping where they were going", () => {
    expect(decideAccess("/hi/settings", "?tab=x", none)).toEqual({
      action: "redirect",
      to: "/hi/login?next=%2Fhi%2Fsettings%3Ftab%3Dx",
    });
  });

  it("uses the silent refresh page when only the session hint is left", () => {
    expect(decideAccess("/en/dashboard", "", { access: false, sessionHint: true })).toEqual({
      action: "redirect",
      to: "/en/refresh?next=%2Fen%2Fdashboard",
    });
  });

  it("lets signed-in users through and keeps them off login/register", () => {
    const signedIn = { access: true, sessionHint: true };
    expect(decideAccess("/en/profile", "", signedIn)).toEqual({ action: "allow" });
    expect(decideAccess("/en/login", "", signedIn)).toEqual({
      action: "redirect",
      to: "/en/dashboard",
    });
    expect(decideAccess("/hi/register", "", signedIn)).toEqual({
      action: "redirect",
      to: "/hi/dashboard",
    });
  });

  it("never blocks public pages, and matches whole path segments only", () => {
    expect(decideAccess("/en", "", none)).toEqual({ action: "allow" });
    expect(decideAccess("/en/login", "", none)).toEqual({ action: "allow" });
    expect(decideAccess("/en/profiles-public", "", none)).toEqual({ action: "allow" });
    expect(decideAccess("/en/leaderboard/rpsc-ae-civil", "?period=monthly", none)).toEqual({
      action: "allow",
    });
    expect(decideAccess("/hi/u/ramesh_k", "", none)).toEqual({ action: "allow" });
    expect(decideAccess("/en/settings/security", "", none).action).toBe("redirect");
    // test-taking and study pages need a session; exam pages stay public
    expect(decideAccess("/en/attempts/abc", "", none).action).toBe("redirect");
    expect(decideAccess("/hi/results/abc", "", none).action).toBe("redirect");
    expect(decideAccess("/en/exams/rpsc-programmer", "", none)).toEqual({ action: "allow" });
    // buying needs a session; browsing plans does not
    expect(decideAccess("/en/checkout/plan-1", "", none).action).toBe("redirect");
    expect(decideAccess("/en/pricing", "", none)).toEqual({ action: "allow" });
    expect(decideAccess("/hi/plans/all-exams-1-year", "", none)).toEqual({ action: "allow" });
    // invite links are public; refer/points pages need a session
    expect(decideAccess("/en/r/MEENA4K", "", none)).toEqual({ action: "allow" });
    expect(decideAccess("/hi/dashboard/points", "", none).action).toBe("redirect");
    expect(decideAccess("/en/exams/rpsc-programmer/notes/x", "", none)).toEqual({
      action: "allow",
    });
  });

  it("splits the locale prefix", () => {
    expect(splitLocale("/hi/dashboard/")).toEqual({ locale: "hi", rest: "/dashboard" });
    expect(splitLocale("/en")).toEqual({ locale: "en", rest: "/" });
  });
});

describe("safeNext", () => {
  it("only allows same-site relative paths", () => {
    expect(safeNext("/en/settings?x=1", "/fallback")).toBe("/en/settings?x=1");
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "", null, undefined]) {
      expect(safeNext(bad, "/fallback")).toBe("/fallback");
    }
  });
});

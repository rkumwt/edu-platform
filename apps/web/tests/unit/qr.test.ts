import { describe, expect, it } from "vitest";
import { qrIdFromScan } from "@/components/qr/qr-scanner";
import { decideAccess } from "@/lib/route-access";

const id = "A".repeat(43);

describe("qrIdFromScan", () => {
  const origin = "https://example.in";

  it("accepts our own approve links, with or without a locale", () => {
    expect(qrIdFromScan(`${origin}/qr/${id}`, origin)).toBe(id);
    expect(qrIdFromScan(`${origin}/hi/qr/${id}`, origin)).toBe(id);
  });

  it("rejects other sites, other paths and malformed ids", () => {
    expect(qrIdFromScan(`https://evil.example/qr/${id}`, origin)).toBeNull();
    expect(qrIdFromScan(`${origin}/en/dashboard`, origin)).toBeNull();
    expect(qrIdFromScan(`${origin}/qr/short`, origin)).toBeNull();
    expect(qrIdFromScan("not a url", origin)).toBeNull();
  });
});

describe("QR routes", () => {
  it("needs a signed-in user to approve or scan", () => {
    expect(decideAccess(`/en/qr/${id}`, "", { access: false, sessionHint: false })).toEqual({
      action: "redirect",
      to: `/en/login?next=${encodeURIComponent(`/en/qr/${id}`)}`,
    });
    expect(decideAccess("/hi/scan", "", { access: true, sessionHint: true })).toEqual({
      action: "allow",
    });
  });

  it("sends signed-in users away from the QR login page", () => {
    expect(decideAccess("/en/login/qr", "", { access: true, sessionHint: true })).toEqual({
      action: "redirect",
      to: "/en/dashboard",
    });
  });
});

import { safeRedirectPath, signState, verifyState } from "./oauth-state.js";

const secret = "s".repeat(32);

describe("OAuth state", () => {
  it("round-trips when the nonce matches", () => {
    const { state, nonce } = signState(secret, { m: "login", d: "/en/dashboard", r: "RAJESH4K" });
    expect(verifyState(secret, state, nonce)).toMatchObject({
      m: "login",
      r: "RAJESH4K",
      d: "/en/dashboard",
    });
  });

  it("rejects a wrong nonce (login CSRF)", () => {
    const { state } = signState(secret, { m: "login", d: "/" });
    const other = signState(secret, { m: "login", d: "/" });
    expect(verifyState(secret, state, other.nonce)).toBeNull();
  });

  it("rejects tampering, other secrets and expiry", () => {
    const { state, nonce } = signState(secret, { m: "link", d: "/", u: "user-1" });
    const [body, sig] = state.split(".");
    const forged = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(body!, "base64url").toString()), u: "victim" }),
    ).toString("base64url");
    expect(verifyState(secret, `${forged}.${sig}`, nonce)).toBeNull();
    expect(verifyState("x".repeat(32), state, nonce)).toBeNull();
    expect(verifyState(secret, state, nonce, Date.now() / 1000 + 601)).toBeNull();
    expect(verifyState(secret, undefined, nonce)).toBeNull();
  });

  it("only allows relative redirect paths", () => {
    expect(safeRedirectPath("/hi/dashboard")).toBe("/hi/dashboard");
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", undefined, 42]) {
      expect(safeRedirectPath(bad)).toBe("/en/dashboard");
    }
  });
});

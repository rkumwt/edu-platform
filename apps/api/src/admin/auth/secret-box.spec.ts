import { SecretBox } from "./secret-box.js";

const key = Buffer.alloc(32, 1).toString("base64");

describe("SecretBox", () => {
  it("round-trips and uses a fresh IV every time", () => {
    const box = new SecretBox(key);
    const a = box.encrypt("JBSWY3DPEHPK3PXP");
    const b = box.encrypt("JBSWY3DPEHPK3PXP");
    expect(a).not.toBe(b);
    expect(a.startsWith("v1:")).toBe(true);
    expect(box.decrypt(a)).toBe("JBSWY3DPEHPK3PXP");
  });

  it("detects tampering and wrong keys", () => {
    const box = new SecretBox(key);
    const enc = box.encrypt("secret");
    const parts = enc.split(":");
    parts[3] = Buffer.from("other").toString("base64url");
    expect(() => box.decrypt(parts.join(":"))).toThrow();
    expect(() => new SecretBox(Buffer.alloc(32, 2).toString("base64")).decrypt(enc)).toThrow();
  });

  it("rejects short keys", () => {
    expect(() => new SecretBox(Buffer.alloc(16).toString("base64"))).toThrow();
  });
});

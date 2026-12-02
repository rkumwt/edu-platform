import { PasswordService } from "./password.service.js";

describe("PasswordService", () => {
  const passwords = new PasswordService();

  it("hashes with argon2id and verifies", async () => {
    const hash = await passwords.hash("correct horse");
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(await passwords.verify(hash, "correct horse")).toBe(true);
    expect(await passwords.verify(hash, "wrong horse")).toBe(false);
  });

  it("salts every hash", async () => {
    expect(await passwords.hash("same")).not.toBe(await passwords.hash("same"));
  });

  it("returns false (not throws) for missing or malformed hashes", async () => {
    expect(await passwords.verify(null, "x")).toBe(false);
    expect(await passwords.verify("not-a-hash", "x")).toBe(false);
  });
});

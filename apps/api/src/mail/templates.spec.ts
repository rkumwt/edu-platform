import { resetPasswordMail, verifyEmailMail } from "./templates.js";

describe("mail templates", () => {
  it("renders English and Hindi verify emails with the link", () => {
    const en = verifyEmailMail("en", "Asha", "http://x.test/en/verify-email?token=abc");
    expect(en.subject).toBe("Verify your email");
    expect(en.html).toContain("http://x.test/en/verify-email?token=abc");
    expect(verifyEmailMail("hi", "आशा", "http://x").html).toContain("नमस्ते आशा");
  });

  it("escapes user-provided names", () => {
    const m = resetPasswordMail("en", "<script>alert(1)</script>", "http://x");
    expect(m.html).not.toContain("<script>");
    expect(m.html).toContain("&lt;script&gt;");
  });
});

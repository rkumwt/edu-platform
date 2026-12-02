import { type Language } from "@repo/types";

export interface RenderedMail {
  subject: string;
  html: string;
}

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function layout(lang: Language, body: string): string {
  return `<!doctype html><html lang="${lang}"><body style="margin:0;background:#f5f5f5;font-family:-apple-system,Segoe UI,Roboto,'Noto Sans Devanagari',sans-serif">
<div style="max-width:520px;margin:24px auto;background:#fff;border-radius:12px;padding:28px;color:#171717;line-height:1.55">
${body}
<p style="margin-top:28px;font-size:12px;color:#737373">RPSC Exam Prep</p>
</div></body></html>`;
}

function button(url: string, label: string): string {
  return `<p style="margin:24px 0"><a href="${esc(url)}" style="background:#171717;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">${esc(label)}</a></p>
<p style="font-size:13px;color:#737373;word-break:break-all">${esc(url)}</p>`;
}

/** Copy lives here per language; add a key when adding a language. */
const COPY = {
  verify: {
    en: {
      subject: "Verify your email",
      hello: (n: string) => `Hi ${n},`,
      body: "Confirm your email address to finish setting up your account.",
      cta: "Verify email",
      note: "This link expires in 24 hours. If you didn't sign up, you can ignore this email.",
    },
    hi: {
      subject: "अपना ईमेल सत्यापित करें",
      hello: (n: string) => `नमस्ते ${n},`,
      body: "अपना खाता सेट करने के लिए अपना ईमेल पता पुष्टि करें।",
      cta: "ईमेल सत्यापित करें",
      note: "यह लिंक 24 घंटे में समाप्त हो जाएगा। अगर आपने साइन अप नहीं किया है, तो इस ईमेल को अनदेखा करें।",
    },
  },
  reset: {
    en: {
      subject: "Reset your password",
      hello: (n: string) => `Hi ${n},`,
      body: "We received a request to reset your password.",
      cta: "Choose a new password",
      note: "This link expires in 1 hour. If you didn't ask for this, ignore this email — your password won't change.",
    },
    hi: {
      subject: "अपना पासवर्ड रीसेट करें",
      hello: (n: string) => `नमस्ते ${n},`,
      body: "हमें आपका पासवर्ड रीसेट करने का अनुरोध मिला है।",
      cta: "नया पासवर्ड चुनें",
      note: "यह लिंक 1 घंटे में समाप्त हो जाएगा। अगर आपने यह अनुरोध नहीं किया है, तो इस ईमेल को अनदेखा करें — आपका पासवर्ड नहीं बदलेगा।",
    },
  },
} as const;

function render(kind: keyof typeof COPY, lang: Language, name: string, url: string): RenderedMail {
  const c = COPY[kind][lang];
  return {
    subject: c.subject,
    html: layout(
      lang,
      `<p>${esc(c.hello(name))}</p><p>${esc(c.body)}</p>${button(url, c.cta)}<p style="font-size:13px;color:#525252">${esc(c.note)}</p>`,
    ),
  };
}

export const verifyEmailMail = (lang: Language, name: string, url: string) =>
  render("verify", lang, name, url);
export const resetPasswordMail = (lang: Language, name: string, url: string) =>
  render("reset", lang, name, url);

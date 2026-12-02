import { type ContactInput } from "@repo/types";
import { esc } from "../../mail/templates.js";

const TOPIC: Record<ContactInput["topic"], string> = {
  general: "General",
  payment: "Payment / plan",
  technical: "Technical problem",
  content: "Content / question error",
  other: "Other",
};

/** Message to the support inbox; reply goes straight to the sender. */
export function contactMail(m: ContactInput, meta: { ip: string; userAgent: string }) {
  const row = (k: string, v: string) =>
    `<tr><td style="padding:4px 12px 4px 0;color:#737373">${k}</td><td>${esc(v)}</td></tr>`;
  return {
    subject: `[Contact · ${TOPIC[m.topic]}] ${m.name}`.slice(0, 150),
    html: `<!doctype html><html><body style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#171717">
<h2 style="margin:0 0 12px">New contact form message</h2>
<table style="font-size:14px;border-collapse:collapse">
${row("Name", m.name)}${row("Email", m.email)}${m.phone ? row("Phone", m.phone) : ""}${row("Topic", TOPIC[m.topic])}
</table>
<p style="white-space:pre-wrap;border-left:3px solid #e5e5e5;padding-left:12px;margin:16px 0">${esc(m.message)}</p>
<p style="font-size:12px;color:#737373">IP ${esc(meta.ip)} · ${esc(meta.userAgent.slice(0, 200))}</p>
</body></html>`,
  };
}

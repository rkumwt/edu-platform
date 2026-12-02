const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Admin emails are English-only (the admin panel is English). */
export function adminInviteMail(roleName: string, url: string, invitedBy: string | null) {
  return {
    subject: "You're invited to the RPSC Exam Prep admin panel",
    html: `<!doctype html><html lang="en"><body style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#f5f5f5;margin:0">
<div style="max-width:520px;margin:24px auto;background:#fff;border-radius:12px;padding:28px;color:#171717;line-height:1.55">
<p>${invitedBy ? `${esc(invitedBy)} invited you` : "You've been invited"} to join the admin team as <b>${esc(roleName)}</b>.</p>
<p>Set your password and two-factor authentication to activate your account.</p>
<p style="margin:24px 0"><a href="${esc(url)}" style="background:#171717;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Accept invitation</a></p>
<p style="font-size:13px;color:#737373;word-break:break-all">${esc(url)}</p>
<p style="font-size:13px;color:#525252">This link expires in 48 hours. If you weren't expecting it, ignore this email.</p>
</div></body></html>`,
  };
}

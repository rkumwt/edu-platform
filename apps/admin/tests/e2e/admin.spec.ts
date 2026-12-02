import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";
import { generate } from "otplib";

const MAILPIT = "http://localhost:8025/api/v1";
const PASSWORD = "admin e2e password 1";
const unique = (tag: string) =>
  `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e5)}@example.test`;

/** What a new deployment does: `pnpm cli admin:invite-super <email>` prints the invite link. */
function cliSuperAdminInvite(email: string): string {
  const out = execFileSync("pnpm", ["--dir", "../api", "cli", "admin:invite-super", email], {
    encoding: "utf8",
  });
  const url = /http\S+\/invite\?token=[\w-]+/.exec(out)?.[0];
  if (!url) throw new Error(`No invite URL in CLI output:\n${out}`);
  return url;
}

async function inviteLinkFromEmail(to: string): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const { messages } = (await (
      await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:"${to}"`)}`)
    ).json()) as { messages: { ID: string }[] };
    if (messages[0]) {
      const msg = (await (await fetch(`${MAILPIT}/message/${messages[0].ID}`)).json()) as {
        Text: string;
      };
      const url = /http\S+\/invite\?token=[\w-]+/.exec(msg.Text)?.[0];
      if (url) return url;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`No invite email for ${to}`);
}

/** Accept invite → set password → scan "QR" (read the key) → enter code. Returns the TOTP secret. */
async function acceptAndEnroll(page: Page, inviteUrl: string, name: string): Promise<string> {
  await page.goto(inviteUrl.replace(/^https?:\/\/[^/]+/, ""));
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Choose a password").fill(PASSWORD);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/setup-2fa/);
  await expect(page.getByAltText(/QR code/)).toBeVisible();
  await page.getByText("Can't scan? Enter this key instead").click();
  const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
  await page.getByLabel("Code from the app").fill(await generate({ secret }));
  await page.getByRole("button", { name: "Turn on 2FA and continue" }).click();
  await expect(
    page.getByRole("heading", { name: new RegExp(`Welcome, ${name.split(" ")[0]}`) }),
  ).toBeVisible();
  return secret;
}

test("Super Admin invites a Content Manager who enrolls 2FA, sees only content menus, and is audited", async ({
  browser,
}) => {
  const rootEmail = unique("root");
  const root = await browser.newPage();
  await acceptAndEnroll(root, cliSuperAdminInvite(rootEmail), "Root Admin");
  await expect(root.getByRole("link", { name: "Admins" })).toBeVisible();

  // Invite a Content Manager from the UI
  const cmEmail = unique("cm");
  await root.getByRole("link", { name: "Admins" }).click();
  await root.getByRole("button", { name: "Invite admin" }).click();
  await root.getByLabel("Email").fill(cmEmail);
  await root.getByRole("combobox").click();
  await root.getByRole("option", { name: "Content Manager" }).click();
  await root.getByRole("button", { name: "Send invitation" }).click();
  await expect(root.getByText(`Invitation sent to ${cmEmail}`)).toBeVisible();
  await root.getByRole("button", { name: "Done" }).click();
  await expect(root.locator("li").getByText(cmEmail)).toBeVisible(); // pending invites list

  // Content Manager accepts from the email, enrolls 2FA
  const cm = await (await browser.newContext()).newPage();
  const secret = await acceptAndEnroll(cm, await inviteLinkFromEmail(cmEmail), "Kavya Content");

  // Only content-related menu items (+ dashboard and own account)
  const nav = cm.getByRole("navigation", { name: "Admin" });
  for (const item of ["Subjects & topics", "Question bank", "Tests"])
    await expect(nav.getByText(item)).toBeVisible();
  for (const item of ["Users", "Admins", "Roles", "Activity log"])
    await expect(nav.getByText(item, { exact: true })).toHaveCount(0);

  // Sign out and back in with password + TOTP (next 30 s step: codes are single-use)
  await cm.getByRole("button", { name: "Sign out" }).click();
  await expect(cm).toHaveURL(/\/login/);
  await cm.getByLabel("Email").fill(cmEmail);
  await cm.getByLabel("Password").fill(PASSWORD);
  await cm.getByRole("button", { name: "Continue" }).click();
  await cm
    .getByLabel("Authentication code")
    .fill(await generate({ secret, epoch: Math.floor(Date.now() / 1000) + 30 }));
  await cm.getByRole("button", { name: "Verify" }).click();
  await expect(cm.getByRole("heading", { name: /Welcome, Kavya/ })).toBeVisible();

  // Direct navigation to a forbidden page shows no data
  await cm.goto("/users");
  await expect(cm.getByText("You don't have access to this page.")).toBeVisible();

  // The Content Manager's actions are in the activity log
  await root.goto("/activity-log");
  await root.getByLabel("Action starts with").fill("admin.");
  await root.getByRole("button", { name: "Filter" }).click();
  for (const action of [
    "admin.invite",
    "admin.invite_accepted",
    "admin.2fa_enabled",
    "admin.login",
    "admin.logout",
  ]) {
    await expect(root.getByRole("cell", { name: action, exact: true }).first()).toBeVisible();
  }
  await expect(root.getByRole("cell", { name: "Kavya Content" }).first()).toBeVisible();
});

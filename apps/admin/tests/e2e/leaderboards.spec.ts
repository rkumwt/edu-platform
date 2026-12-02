import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";
import { generate } from "otplib";

const API = process.env.API_URL || "http://localhost:4000/api/v1";
const WEB = process.env.WEB_URL || "http://localhost:3000";
const unique = (tag: string) => `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e5)}`;

async function superAdmin(page: Page) {
  const out = execFileSync(
    "pnpm",
    ["--dir", "../api", "cli", "admin:invite-super", `${unique("boards-root")}@example.test`],
    { encoding: "utf8" },
  );
  const url = /http\S+\/invite\?token=[\w-]+/.exec(out)![0];
  await page.goto(url.replace(/^https?:\/\/[^/]+/, ""));
  await page.getByLabel("Full name").fill("Boards Root");
  await page.getByLabel("Choose a password").fill("boards root pass 1");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Can't scan? Enter this key instead").click();
  const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
  await page.getByLabel("Code from the app").fill(await generate({ secret }));
  await page.getByRole("button", { name: "Turn on 2FA and continue" }).click();
  await expect(page.getByRole("heading", { name: /Welcome, Boards/ })).toBeVisible();
}

const profileStatus = async (username: string) =>
  (await fetch(`${API}/public/profiles/${username}`, { headers: { "x-dev-skip-throttle": "1" } }))
    .status;

test("admin hides a profile, reserves a username and queues a recompute", async ({ page }) => {
  const studentEmail = `${unique("pw-hide")}@example.test`;
  const res = await fetch(`${API}/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-dev-skip-throttle": "1" },
    body: JSON.stringify({
      email: studentEmail,
      password: "student pass 123",
      fullName: "Hide Me",
    }),
  });
  expect(res.ok).toBe(true);
  await superAdmin(page);

  // Find the student and read their username
  await page.getByRole("link", { name: "Users", exact: true }).click();
  await page.getByPlaceholder(/Search/).fill(studentEmail);
  await page
    .getByRole("row", { name: /Hide Me/ })
    .getByRole("link")
    .first()
    .click();
  await expect(page.getByLabel("Reason (kept in the activity log)")).toBeVisible();
  const username = (
    (await page
      .getByText(/^@[a-z0-9_]+$/)
      .first()
      .textContent()) ?? ""
  ).slice(1);
  expect(username).not.toBe("");
  expect(await profileStatus(username)).toBe(200);

  // Hide → public profile 404s; unhide → back
  await page.getByLabel("Reason (kept in the activity log)").fill("Offensive bio");
  await page.getByRole("button", { name: "Hide profile" }).click();
  await expect(page.getByText("Offensive bio")).toBeVisible();
  await expect(page.getByText("hidden", { exact: true })).toBeVisible();
  await expect.poll(() => profileStatus(username)).toBe(404);
  await page.getByRole("button", { name: "Unhide profile" }).click();
  await expect(page.getByRole("button", { name: "Hide profile" })).toBeVisible();
  await expect.poll(() => profileStatus(username)).toBe(200);

  // Reserved usernames: taken names are refused, free ones reserved and released
  await page.getByRole("link", { name: "Reserved usernames" }).click();
  await page.getByLabel("Username to reserve").fill(username);
  await page.getByRole("button", { name: "Reserve" }).click();
  await expect(page.getByText(/already uses this username/)).toBeVisible();
  const name = `pw${Date.now().toString(36)}`;
  await page.getByLabel("Username to reserve").fill(name);
  await page.getByRole("button", { name: "Reserve" }).click();
  await page.getByLabel("Search reserved").fill(name);
  await expect(page.getByRole("listitem").filter({ hasText: name })).toBeVisible();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: `Release ${name}` }).click();
  await expect(page.getByRole("listitem").filter({ hasText: name })).toHaveCount(0);

  // Recompute
  await page.getByRole("link", { name: "Leaderboards" }).click();
  await page.getByRole("button", { name: "Recompute now" }).click();
  await expect(page.getByText(/Recompute queued/)).toBeVisible();
  await expect(page.getByRole("link", { name: "View public boards" })).toHaveAttribute(
    "href",
    `${WEB}/en/leaderboard`,
  );
});

import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";
import { generate } from "otplib";

const API = process.env.API_URL || "http://localhost:4000/api/v1";
const unique = (tag: string) => `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e5)}`;

async function superAdmin(page: Page) {
  const out = execFileSync(
    "pnpm",
    ["--dir", "../api", "cli", "admin:invite-super", `${unique("rewards-root")}@example.test`],
    { encoding: "utf8" },
  );
  const url = /http\S+\/invite\?token=[\w-]+/.exec(out)![0];
  await page.goto(url.replace(/^https?:\/\/[^/]+/, ""));
  await page.getByLabel("Full name").fill("Rewards Root");
  await page.getByLabel("Choose a password").fill("rewards root pass 1");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Can't scan? Enter this key instead").click();
  const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
  await page.getByLabel("Code from the app").fill(await generate({ secret }));
  await page.getByRole("button", { name: "Turn on 2FA and continue" }).click();
  await expect(page.getByRole("heading", { name: /Welcome, Rewards/ })).toBeVisible();
}

test("admin creates an affiliate code, adjusts a student's points and sees settings", async ({
  page,
}) => {
  const studentEmail = `${unique("pw-points")}@example.test`;
  const res = await fetch(`${API}/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-dev-skip-throttle": "1" },
    body: JSON.stringify({
      email: studentEmail,
      password: "student pass 123",
      fullName: "Point Me",
    }),
  });
  expect(res.ok).toBe(true);
  await superAdmin(page);

  // Affiliate
  const code = `PW${Date.now().toString(36).toUpperCase().slice(-6)}`;
  await page.getByRole("link", { name: "Affiliates" }).click();
  await page.getByRole("button", { name: "New affiliate" }).click();
  await page.getByLabel("Name").fill("Playwright Academy");
  await page.getByLabel("Code").fill(code);
  await page.getByLabel("First-plan discount (%)").fill("15");
  await page.getByRole("button", { name: "Save affiliate" }).click();
  const row = page.getByRole("row", { name: new RegExp(code) });
  await expect(row.getByText("15%")).toBeVisible();
  await expect(row.getByText(`/r/${code}`)).toBeVisible();

  // Points
  await page.getByRole("link", { name: "Points", exact: true }).click();
  await page.getByLabel("Student").fill(studentEmail);
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByTestId("admin-points-balance")).toHaveText("0 points");
  await page.getByLabel("Points (+/−)").fill("120");
  await page.getByLabel("Reason").fill("Quiz contest winner");
  await page.getByRole("button", { name: "Apply adjustment" }).click();
  await expect(page.getByTestId("admin-points-balance")).toHaveText("120 points");
  await expect(page.getByRole("cell", { name: /Quiz contest winner/ })).toBeVisible();
  await page.getByLabel("Points (+/−)").fill("-500");
  await page.getByLabel("Reason").fill("Too much");
  await page.getByRole("button", { name: "Apply adjustment" }).click();
  await expect(page.getByText(/Only 120 points available/)).toBeVisible();

  // Settings page loads with the defaults
  await page.getByRole("link", { name: "Referral & points settings" }).click();
  await expect(page.getByLabel("Referral reward (points)")).toHaveValue("50");

  // Referrals page (flagged view) renders
  await page.getByRole("link", { name: "Referrals" }).click();
  await expect(page.getByRole("heading", { name: "Referrals" })).toBeVisible();
});

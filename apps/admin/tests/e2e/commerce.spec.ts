import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";
import { generate } from "otplib";

const API = process.env.API_URL || "http://localhost:4000/api/v1";
const unique = (tag: string) => `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e5)}`;

async function superAdmin(page: Page) {
  const out = execFileSync(
    "pnpm",
    ["--dir", "../api", "cli", "admin:invite-super", `${unique("finance-root")}@example.test`],
    { encoding: "utf8" },
  );
  const url = /http\S+\/invite\?token=[\w-]+/.exec(out)![0];
  await page.goto(url.replace(/^https?:\/\/[^/]+/, ""));
  await page.getByLabel("Full name").fill("Finance Root");
  await page.getByLabel("Choose a password").fill("finance root pass 1");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Can't scan? Enter this key instead").click();
  const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
  await page.getByLabel("Code from the app").fill(await generate({ secret }));
  await page.getByRole("button", { name: "Turn on 2FA and continue" }).click();
  await expect(page.getByRole("heading", { name: /Welcome, Finance/ })).toBeVisible();
}

test("admin creates a plan, grants a student access and revokes it", async ({ page }) => {
  const studentEmail = `${unique("pw-grant")}@example.test`;
  const res = await fetch(`${API}/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-dev-skip-throttle": "1" },
    body: JSON.stringify({
      email: studentEmail,
      password: "student pass 123",
      fullName: "Grant Me",
    }),
  });
  expect(res.ok).toBe(true);

  await superAdmin(page);
  const slug = unique("plan").toLowerCase();

  // Plan
  await page.getByRole("link", { name: "Plans" }).click();
  await page.getByRole("button", { name: "New plan" }).click();
  await page.getByLabel("Name (English)").fill(`Test plan ${slug}`);
  await page.getByLabel("Name (Hindi)").fill("टेस्ट प्लान");
  await page.getByLabel("Slug").fill(slug);
  await page.getByLabel("Price (₹)").fill("249");
  await page.getByLabel("Days").fill("30");
  await page.getByRole("button", { name: "Save plan" }).click();
  const planRow = page.getByRole("row", { name: new RegExp(slug) });
  await expect(planRow.getByText("₹249")).toBeVisible();

  // Grant
  await page.getByRole("link", { name: "Subscriptions" }).click();
  await page.getByRole("button", { name: "Grant access" }).click();
  await page.getByLabel("Student email or RPX id").fill(studentEmail);
  await page.getByLabel("Plan").click();
  await page.getByRole("option", { name: `Test plan ${slug}` }).click();
  await page.getByLabel("Reason (kept in the record)").fill("Scholarship winner");
  await page.getByRole("dialog").getByRole("button", { name: "Grant" }).click();
  await page.getByLabel("Search subscriptions").fill(studentEmail);
  const subRow = page.getByRole("row", { name: new RegExp(studentEmail) });
  await expect(subRow.getByText("active", { exact: true })).toBeVisible();
  await expect(subRow.getByText("manual")).toBeVisible();

  // Revoke (reason via prompt)
  page.once("dialog", (d) => void d.accept("Granted by mistake"));
  await subRow.getByRole("button", { name: "Revoke" }).click();
  await expect(subRow.getByText("revoked", { exact: true })).toBeVisible();

  // Dashboard shows revenue tiles
  await page.getByRole("link", { name: "Dashboard" }).click();
  await expect(page.getByText("Revenue (30 days)")).toBeVisible();
});

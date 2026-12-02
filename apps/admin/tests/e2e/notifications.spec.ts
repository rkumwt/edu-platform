import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";
import { generate } from "otplib";

const unique = (tag: string) => `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e5)}`;

async function superAdmin(page: Page) {
  const out = execFileSync(
    "pnpm",
    ["--dir", "../api", "cli", "admin:invite-super", `${unique("push-root")}@example.test`],
    { encoding: "utf8" },
  );
  const url = /http\S+\/invite\?token=[\w-]+/.exec(out)![0];
  await page.goto(url.replace(/^https?:\/\/[^/]+/, ""));
  await page.getByLabel("Full name").fill("Push Root");
  await page.getByLabel("Choose a password").fill("push root pass 1");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Can't scan? Enter this key instead").click();
  const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
  await page.getByLabel("Code from the app").fill(await generate({ secret }));
  await page.getByRole("button", { name: "Turn on 2FA and continue" }).click();
  await expect(page.getByRole("heading", { name: /Welcome, Push/ })).toBeVisible();
}

test("admin sends a push notification to one exam's students", async ({ page }) => {
  await superAdmin(page);
  await page.getByRole("link", { name: "Notifications" }).click();
  await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible();
  await expect(page.getByText(/Reaches \d+ students? on \d+ devices?/)).toBeVisible();

  await page.getByLabel("Send to").selectOption("exam");
  await page.getByLabel("Exam").selectOption({ label: "RPSC Programmer" });
  const title = unique("Mock test live");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Message").fill("Full-length mock #3 is now open. Good luck!");

  // Off-site links are refused by the API
  await page.getByLabel(/Open this page on tap/).fill("https://example.com");
  await page.getByRole("button", { name: "Send now" }).click();
  await expect(page.getByText(/url: must be a path on this site/)).toBeVisible();

  await page.getByLabel(/Open this page on tap/).fill("/en/tests");
  await page.getByRole("button", { name: "Send now" }).click();
  await expect(page.getByText("Notification queued")).toBeVisible();
  const row = page.getByRole("row", { name: new RegExp(title) });
  await expect(row).toContainText("RPSC Programmer");
  // Finishes sending (counters replace the status badge)
  await expect(row.getByText(/^\d+ \/ \d+$/)).toBeVisible({ timeout: 20_000 });
});

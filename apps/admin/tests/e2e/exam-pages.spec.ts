import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";
import { generate } from "otplib";

const API = process.env.API_URL || "http://localhost:4000/api/v1";
const unique = (tag: string) => `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e5)}`;

async function superAdmin(page: Page) {
  const out = execFileSync(
    "pnpm",
    ["--dir", "../api", "cli", "admin:invite-super", `${unique("pages-root")}@example.test`],
    { encoding: "utf8" },
  );
  const url = /http\S+\/invite\?token=[\w-]+/.exec(out)![0];
  await page.goto(url.replace(/^https?:\/\/[^/]+/, ""));
  await page.getByLabel("Full name").fill("Pages Root");
  await page.getByLabel("Choose a password").fill("pages root pass 1");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Can't scan? Enter this key instead").click();
  const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
  await page.getByLabel("Code from the app").fill(await generate({ secret }));
  await page.getByRole("button", { name: "Turn on 2FA and continue" }).click();
  await expect(page.getByRole("heading", { name: /Welcome, Pages/ })).toBeVisible();
}

const publicFaqs = async () =>
  (
    (await (
      await fetch(`${API}/content/exams/doit-informatics-assistant`, {
        headers: { "x-dev-skip-throttle": "1" },
      })
    ).json()) as { data: { faqs: { q: string }[] } }
  ).data.faqs.map((f) => f.q);

test("content manager adds and removes an FAQ on an exam page", async ({ page }) => {
  await superAdmin(page);
  await page.getByRole("link", { name: "Exam pages" }).click();
  await page.getByRole("tab", { name: "DoIT Informatics Assistant" }).click();
  await expect(page.getByLabel("English", { exact: true })).toBeVisible();
  const n = await page.getByRole("group", { name: /^FAQ \d+$/ }).count();
  const q = `Is there an interview? ${Date.now()}`;

  await page.getByRole("button", { name: "Add FAQ" }).click();
  const i = n + 1;
  await page.getByLabel(`FAQ ${i} question (English)`).fill(q);
  await page.getByLabel(`FAQ ${i} question (Hindi)`).fill("क्या साक्षात्कार है?");
  await page.getByLabel(`FAQ ${i} answer (English)`).fill("Check the notification.");
  await page.getByLabel(`FAQ ${i} answer (Hindi)`).fill("अधिसूचना देखें।");
  await page.getByRole("button", { name: "Save exam page" }).click();
  await expect(page.getByText(/Saved/)).toBeVisible();
  expect(await publicFaqs()).toContain(q);

  // Half-filled rows are rejected, then remove ours to leave the demo content as it was
  await page.getByRole("button", { name: "Add FAQ" }).click();
  await page.getByRole("button", { name: "Save exam page" }).click();
  await expect(page.getByText(/check|invalid|required|at least/i).first()).toBeVisible();
  await page.getByRole("button", { name: `Remove FAQ ${i + 1}` }).click();
  await page.getByRole("button", { name: `Remove FAQ ${i}` }).click();
  await page.getByRole("button", { name: "Save exam page" }).click();
  await expect.poll(publicFaqs).not.toContain(q);
});

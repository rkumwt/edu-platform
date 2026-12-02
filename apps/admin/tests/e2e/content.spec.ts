import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";
import { generate } from "otplib";

const unique = (tag: string) => `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e5)}`;

async function superAdmin(page: Page) {
  const out = execFileSync(
    "pnpm",
    ["--dir", "../api", "cli", "admin:invite-super", `${unique("content-root")}@example.test`],
    { encoding: "utf8" },
  );
  const url = /http\S+\/invite\?token=[\w-]+/.exec(out)![0];
  await page.goto(url.replace(/^https?:\/\/[^/]+/, ""));
  await page.getByLabel("Full name").fill("Content Root");
  await page.getByLabel("Choose a password").fill("content root pass 1");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Can't scan? Enter this key instead").click();
  const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
  await page.getByLabel("Code from the app").fill(await generate({ secret }));
  await page.getByRole("button", { name: "Turn on 2FA and continue" }).click();
  await expect(page.getByRole("heading", { name: /Welcome, Content/ })).toBeVisible();
}

test("publisher builds and publishes a test from a new subject and question", async ({ page }) => {
  await superAdmin(page);
  const slug = unique("algo").toLowerCase();

  // Subject
  await page.getByRole("link", { name: "Subjects & topics" }).click();
  await page.getByRole("button", { name: "Subject" }).click();
  await page.getByLabel("Name (English)").fill(`Algorithms ${slug}`);
  await page.getByLabel("Name (Hindi)").fill("एल्गोरिदम");
  await page.getByLabel("Slug").fill(slug);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(`Algorithms ${slug}`)).toBeVisible();

  // Question (draft) → publish
  const questionText = `What is the time complexity of binary search? ${slug}`;
  await page.getByRole("link", { name: "Question bank" }).click();
  await page.getByRole("button", { name: "New question" }).click();
  await page.getByLabel("Subject").click();
  await page.getByRole("option", { name: `Algorithms ${slug}` }).click();
  await page.getByLabel("Question", { exact: true }).fill(questionText);
  for (const [k, v] of [
    ["A", "O(n)"],
    ["B", "O(log n)"],
    ["C", "O(1)"],
    ["D", "O(n log n)"],
  ])
    await page.locator(`#opt-text-${k}`).fill(v!);
  await page.getByRole("radio", { name: "Option B is correct" }).click();
  await page.getByRole("button", { name: "Save as draft" }).click();
  await page.getByPlaceholder("Search question text…").fill(slug);
  const row = page.getByRole("row", { name: new RegExp(slug) });
  await expect(row.getByText("draft")).toBeVisible();
  await row.getByRole("button", { name: "Publish" }).click();
  await expect(row.getByText("published")).toBeVisible();

  // Test → add question → publish
  await page.getByRole("link", { name: "Tests" }).click();
  await page.getByRole("button", { name: "New test" }).click();
  await page.getByLabel("Title").fill(`Algorithms sprint ${slug}`);
  await page.getByLabel("Minutes").fill("5");
  await page.getByText("Free test (no subscription needed)").click();
  await page.getByRole("button", { name: "Create and add questions" }).click();
  await expect(page.getByRole("heading", { name: `Algorithms sprint ${slug}` })).toBeVisible();
  await page.getByLabel("Search question bank").fill(slug);
  await page.getByRole("button", { name: new RegExp(slug) }).click();
  await page.getByRole("button", { name: "Save question list" }).click();
  await expect(page.getByText("Questions (1)")).toBeVisible();
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Published tests are read-only")).toBeVisible();

  // Students can see it now
  const res = await fetch("http://localhost:4000/api/v1/tests?exam=rpsc-programmer");
  const tests = ((await res.json()) as { data: { title: string; questionCount: number }[] }).data;
  expect(tests.find((t) => t.title === `Algorithms sprint ${slug}`)).toMatchObject({
    questionCount: 1,
  });

  // ...and the trail is in the activity log
  await page.getByRole("link", { name: "Activity log" }).click();
  for (const action of [
    "subject.create",
    "question.create",
    "question.publish",
    "test.create",
    "test.questions",
    "test.publish",
  ]) {
    await expect(page.getByRole("cell", { name: action, exact: true }).first()).toBeVisible();
  }
});

import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { register, uniqueEmail } from "./helpers";

const recompute = () =>
  execFileSync("pnpm", ["--dir", "../api", "cli", "leaderboards:recompute"], { encoding: "utf8" });

/** Uses the dev demo content ("Free Mock Test 1" for RPSC Programmer, seeded by `db:seed`). */
test("a ranked attempt puts the student on the public board and their profile", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const name = `Lakshya ${Date.now().toString(36)}`;
  await register(page, {
    email: uniqueEmail("pw-board"),
    password: "playwright pass 123",
    name,
  });
  await expect(page).toHaveURL(/onboarding/);
  await page.getByText("RPSC Programmer", { exact: true }).click();
  await page.getByRole("combobox").click();
  await page.getByRole("option", { name: "Jaipur" }).click();
  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(page).toHaveURL(/\/en\/dashboard$/);
  await expect(page.getByText("My rank")).toBeVisible();

  // One ranked attempt
  await page.goto("/en/tests");
  const card = page.locator("div[data-slot=card]", { hasText: "Free Mock Test 1" });
  await card.getByRole("link", { name: "Start test" }).click();
  await page.getByRole("button", { name: "Start test" }).click();
  await expect(page.getByText("Question 1 of 8")).toBeVisible();
  await page.getByRole("radio", { name: /Queue/ }).click();
  await expect(page.getByText("All answers saved")).toBeVisible();
  await page.getByRole("button", { name: "Submit test" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Submit test" }).click();
  await expect(page).toHaveURL(/\/en\/results\//);

  recompute();

  // Dashboard widget shows a rank on every board
  await page.goto("/en/dashboard");
  const widget = page.getByTestId("my-rank-rpsc-programmer");
  await expect(widget.getByText(/^#\d+ of \d+$/)).toHaveCount(3);
  await page.getByRole("link", { name: "View my public profile" }).click();
  await expect(page).toHaveURL(/\/en\/u\/[a-z0-9_]+$/);
  const profileUrl = new URL(page.url()).pathname;

  // Signed-out visitor: board and profile are public, no email leaks
  const anon = await (await browser.newContext()).newPage();
  await anon.goto("/en/leaderboard/rpsc-programmer?period=all_time");
  await expect(anon.getByRole("heading", { name: /RPSC Programmer/ })).toBeVisible();
  const row = anon.getByRole("listitem").filter({ hasText: name });
  // The board page caches API data for 60 s (stale-while-revalidate): reload until fresh.
  await expect(async () => {
    await anon.reload();
    await expect(row).toBeVisible({ timeout: 1_000 });
  }).toPass({ intervals: [2_000, 5_000], timeout: 90_000 });
  await expect(row.getByText(/^#\d+$/)).toBeVisible();
  await expect(anon.getByText(/@example\.test/)).toHaveCount(0);
  await row.getByRole("link", { name }).click();
  await expect(anon).toHaveURL(new RegExp(`${profileUrl}$`));
  await expect(anon.getByRole("heading", { name })).toBeVisible();
  await expect(anon.getByText("Tests taken")).toBeVisible();
  await expect(anon.getByText("Free Mock Test 1")).toBeVisible();
  await expect(anon.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  // Unknown profile → 404 page
  const missing = await anon.goto("/en/u/no_such_student_zz");
  expect(missing?.status()).toBe(404);
});

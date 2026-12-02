import { expect, test } from "@playwright/test";
import { register, uniqueEmail } from "./helpers";

/** Uses the dev demo content ("Free Mock Test 1" for RPSC Programmer, seeded by `db:seed`). */
test("student takes a free mock test and sees score, rank and solutions", async ({ page }) => {
  await register(page, {
    email: uniqueEmail("pw-test"),
    password: "playwright pass 123",
    name: "Tanvi Mehta",
  });
  await expect(page).toHaveURL(/onboarding/);
  await page.getByText("RPSC Programmer", { exact: true }).click();
  await page.getByRole("combobox").click();
  await page.getByRole("option", { name: "Jaipur" }).click();
  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(page).toHaveURL(/\/en\/dashboard$/);

  await page.getByRole("link", { name: "Mock tests" }).first().click();
  const card = page.locator("div[data-slot=card]", { hasText: "Free Mock Test 1" });
  await card.getByRole("link", { name: "Start test" }).click();
  await expect(page.getByText("Before you start")).toBeVisible();
  await page.getByRole("button", { name: "Start test" }).click();

  await expect(page).toHaveURL(/\/en\/attempts\//);
  await expect(page.getByRole("timer")).toBeVisible();
  await expect(page.getByText("Question 1 of 8")).toBeVisible();
  await page.getByRole("radio", { name: /Queue/ }).click(); // correct
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("radio", { name: /^A Queue/ }).click(); // wrong (stack is correct)
  await expect(page.getByText("All answers saved")).toBeVisible();

  await page.getByRole("button", { name: "Submit test" }).click();
  await expect(page.getByText(/Answered 2 of 8/)).toBeVisible();
  await page.getByRole("alertdialog").getByRole("button", { name: "Submit test" }).click();

  await expect(page).toHaveURL(/\/en\/results\//);
  await expect(page.getByTestId("score")).toHaveText("0.67"); // 1 − 0.33
  await expect(page.getByText(/^\d+ of \d+$/)).toBeVisible(); // rank
  await page.getByRole("button", { name: "Wrong" }).click();
  await expect(page.getByText("Your answer")).toHaveCount(1);
  await expect(page.getByText(/Operands are pushed/)).toBeVisible(); // explanation
});

test("premium content stays locked", async ({ page }) => {
  await register(page, {
    email: uniqueEmail("pw-locked"),
    password: "playwright pass 123",
    name: "Locked Out",
  });
  await page.goto("/en/exams/rpsc-programmer");
  await page.getByRole("link", { name: /Normal forms with worked examples/ }).click();
  await expect(page.getByText("This is premium content")).toBeVisible();
});

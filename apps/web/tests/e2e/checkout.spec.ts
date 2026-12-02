import { expect, test } from "@playwright/test";
import { linkFromEmail, register, uniqueEmail } from "./helpers";

/** Needs PAYMENT_GATEWAY=mock and the demo plans/content from `db:seed`. */
test("student buys a plan with the test gateway and unlocks premium content", async ({ page }) => {
  const email = uniqueEmail("pw-buy");
  await register(page, { email, password: "playwright pass 123", name: "Kavya Joshi" });
  await expect(page).toHaveURL(/onboarding/);
  await page.getByText("RPSC Programmer", { exact: true }).click();
  await page.getByRole("combobox").click();
  await page.getByRole("option", { name: "Jaipur" }).click();
  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(page).toHaveURL(/\/en\/dashboard$/);

  // Locked content points to the plans
  await page.goto("/en/exams/rpsc-programmer");
  await page.getByRole("link", { name: /Normal forms with worked examples/ }).click();
  await expect(page.getByText("This is premium content")).toBeVisible();
  await page.getByRole("link", { name: "See plans" }).click();
  await expect(page).toHaveURL(/\/en\/pricing/);

  // Checkout requires a verified email
  const card = page.locator("div[data-slot=card]", { hasText: "RPSC Programmer — 6 months" });
  await card.getByRole("link", { name: "Choose plan" }).click();
  await expect(page.getByText("Verify your email before buying a plan.")).toBeVisible();
  const link = await linkFromEmail(email, "/en/verify-email");
  const checkoutUrl = page.url();
  await page.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await expect(page.getByText("Your email is verified")).toBeVisible();
  await page.goto(checkoutUrl);

  // First attempt fails, second succeeds
  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  await page.getByRole("button", { name: "Fail the payment" }).click();
  await expect(page.getByText("Payment failed")).toBeVisible();
  await page.getByRole("link", { name: "Try again" }).click();
  await card.getByRole("link", { name: "Choose plan" }).click();
  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  await page.getByRole("button", { name: "Pay successfully" }).click();
  await expect(page.getByText("Payment successful 🎉")).toBeVisible();
  await expect(page.getByRole("link", { name: "Download receipt" })).toBeVisible();

  // Premium is unlocked
  await page.goto("/en/exams/rpsc-programmer");
  await page.getByRole("link", { name: /Normal forms with worked examples/ }).click();
  await expect(page.getByText("This is premium content")).toHaveCount(0);

  // Orders page shows the active plan and both orders
  await page.goto("/en/dashboard/orders");
  await expect(page.getByText(/Active until/)).toBeVisible();
  await expect(page.getByText("Paid", { exact: true })).toBeVisible();
  await expect(page.getByText("Failed", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Receipt" })).toHaveCount(1);
});

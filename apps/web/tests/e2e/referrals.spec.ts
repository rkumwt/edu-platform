import { expect, type Page, test } from "@playwright/test";
import { linkFromEmail, register, uniqueEmail } from "./helpers";

async function onboard(page: Page) {
  await expect(page).toHaveURL(/onboarding/);
  await page.getByText("RPSC Programmer", { exact: true }).click();
  await page.getByRole("combobox").click();
  await page.getByRole("option", { name: "Jaipur" }).click();
  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(page).toHaveURL(/\/en\/dashboard$/);
}

/** Needs PAYMENT_GATEWAY=mock, default reward settings and the demo plans from `db:seed`. */
test("invite link → friend gets the first-plan discount → referrer sees it on hold", async ({
  browser,
}) => {
  // Referrer
  const referrerCtx = await browser.newContext();
  const referrer = await referrerCtx.newPage();
  await register(referrer, {
    email: uniqueEmail("pw-referrer"),
    password: "playwright pass 123",
    name: "Meena Sharma",
  });
  await onboard(referrer);
  await referrer.getByRole("link", { name: "Refer & earn" }).first().click();
  await expect(referrer.getByRole("heading", { name: "Refer & earn" })).toBeVisible();
  const link = await referrer.getByLabel("Your invite link").inputValue();
  expect(link).toMatch(/\/r\/[A-Z0-9]+$/);
  await expect(referrer.getByRole("link", { name: "Share on WhatsApp" })).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/\?text=/,
  );

  // Friend opens the link in a fresh browser
  const friendCtx = await browser.newContext();
  const friend = await friendCtx.newPage();
  await friend.goto(new URL(link).pathname);
  await expect(friend.getByRole("heading", { name: "Meena invited you" })).toBeVisible();
  await expect(friend.getByText(/10% off your first plan/)).toBeVisible();
  await friend.getByRole("link", { name: "Create free account" }).click();
  const code = link.split("/r/")[1]!;
  await expect(friend.getByLabel("Referral code (optional)")).toHaveValue(code);
  const friendEmail = uniqueEmail("pw-friend");
  await register(friend, {
    email: friendEmail,
    password: "playwright pass 123",
    name: "Kiran Rao",
  });
  await onboard(friend);
  const verify = await linkFromEmail(friendEmail, "/en/verify-email");
  await friend.goto(verify.replace(/^https?:\/\/[^/]+/, ""));
  await expect(friend.getByText("Your email is verified")).toBeVisible();

  // Discounted checkout: ₹499 − 10% = ₹449.10
  await friend.goto("/en/pricing");
  const card = friend.locator("div[data-slot=card]", { hasText: "RPSC Programmer — 6 months" });
  await card.getByRole("link", { name: "Choose plan" }).click();
  await expect(friend.getByText(`10% off with code ${code}`)).toBeVisible();
  await expect(friend.getByTestId("checkout-total")).toHaveText("₹449.10");
  await friend.getByRole("button", { name: /^Pay ₹449\.10/ }).click();
  await friend.getByRole("button", { name: "Pay successfully" }).click();
  await expect(friend.getByText("Payment successful 🎉")).toBeVisible();

  // Referrer sees the referral waiting for the hold period
  await referrer.reload();
  await expect(referrer.getByText("Kiran")).toBeVisible();
  await expect(referrer.getByText("Bought — reward on hold")).toBeVisible();
  await expect(referrer.getByTestId("points-badge")).toHaveText("0");

  await referrerCtx.close();
  await friendCtx.close();
});

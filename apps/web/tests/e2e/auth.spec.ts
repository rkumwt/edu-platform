import { expect, test } from "@playwright/test";
import { linkFromEmail, register, uniqueEmail } from "./helpers";

const PASSWORD = "playwright pass 123";

test("sign up → onboard → verify email → edit profile → sign out → sign in", async ({ page }) => {
  const email = uniqueEmail("pw-signup");
  await register(page, { email, password: PASSWORD, name: "Priya Saini" });

  // Onboarding
  await expect(page).toHaveURL(/\/en\/onboarding/);
  await page.getByText("RPSC Programmer", { exact: true }).click();
  await page.getByRole("combobox").click();
  await page.getByRole("option", { name: "Udaipur" }).click();
  await page.getByRole("button", { name: "Finish setup" }).click();

  await expect(page).toHaveURL(/\/en\/dashboard$/);
  await expect(page.getByRole("heading", { name: /Hi Priya/ })).toBeVisible();
  await expect(page.getByText(/Please verify your email/)).toBeVisible();

  // Verify with the real email link
  const link = await linkFromEmail(email, "/en/verify-email");
  await page.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await expect(page.getByText("Your email is verified")).toBeVisible();
  await page.getByRole("link", { name: "Go to dashboard" }).click();
  await expect(page.getByText(/Please verify your email/)).toHaveCount(0);

  // Profile edit
  await page.getByRole("link", { name: "Profile" }).first().click();
  await page.getByLabel("City").fill("Udaipur");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved")).toBeVisible();

  // Sign out → protected page bounces to login → sign back in → returns there
  await page.getByRole("button", { name: "Priya Saini" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/en\/login$/);
  await page.goto("/en/settings");
  await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Fsettings/);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("not the password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Incorrect email or password.")).toBeVisible();

  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/en\/settings$/);
  await expect(page.getByText("This device", { exact: true })).toBeVisible();
});

test("forgot password → reset via email → sign in with the new password", async ({ page }) => {
  const email = uniqueEmail("pw-reset");
  await register(page, { email, password: PASSWORD, name: "Rohit Jain" });
  await expect(page).toHaveURL(/onboarding/);
  await page.context().clearCookies();

  await page.goto("/en/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText(/reset link is on its way/)).toBeVisible();

  const link = await linkFromEmail(email, "/en/reset-password");
  await page.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await page.getByLabel("New password").fill("brand new pass 456");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByText(/Password updated/)).toBeVisible();

  await page.goto("/en/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("brand new pass 456");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/en\/(dashboard|onboarding)/);
});

test("Hindi UI, language switch and referral link prefill", async ({ page }) => {
  await page.goto("/hi/login");
  await expect(page.getByRole("heading", { name: "फिर से स्वागत है" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "hi-IN");

  await page.getByRole("button", { name: "भाषा" }).click();
  await expect(page).toHaveURL(/\/en\/login/);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();

  await page.goto("/en?ref=friend42");
  await page.goto("/en/register");
  await expect(page.getByLabel("Referral code (optional)")).toHaveValue("FRIEND42");
});

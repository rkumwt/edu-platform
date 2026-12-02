import { expect, test } from "@playwright/test";
import { register, uniqueEmail } from "./helpers";

/**
 * Two browsers: a signed-in "phone" approves the QR shown on a signed-out
 * "desktop", which then lands in the app with its own session.
 */
test("desktop signs in by scanning a QR code with a signed-in phone", async ({ browser }) => {
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const phonePage = await phone.newPage();
  const desktopPage = await desktop.newPage();

  await register(phonePage, {
    email: uniqueEmail("qr"),
    password: "qr login pass 1",
    name: "Qr Phone",
  });
  await expect(phonePage).toHaveURL(/\/(onboarding|dashboard)/);

  await desktopPage.goto("/en/login");
  await desktopPage.getByRole("link", { name: "Log in with QR code" }).click();
  const qr = desktopPage.getByRole("img", { name: "QR code to log in" });
  await expect(qr).toBeVisible();
  await expect(desktopPage.getByText(/New code in \d+s/)).toBeVisible();
  const id = await qr.getAttribute("data-qr-id");
  expect(id).toMatch(/^[\w-]{43}$/);

  // What a phone camera would open (no locale: the proxy picks one)
  await phonePage.goto(`/qr/${id}`);
  await expect(phonePage.getByRole("heading", { name: "Log in on a computer?" })).toBeVisible();
  await expect(phonePage.getByText(/Chrome · /)).toBeVisible();
  await expect(desktopPage.getByText("Scanned. Approve on your phone to continue.")).toBeVisible();

  await phonePage.getByRole("button", { name: "Approve" }).click();
  await expect(phonePage.getByText("Approved")).toBeVisible();

  await expect(desktopPage).toHaveURL(/\/en\/(onboarding|dashboard)/, { timeout: 15_000 });

  // The same code can't be used again
  await phonePage.goto(`/en/qr/${id}`);
  await expect(phonePage.getByText("Code expired")).toBeVisible();

  await phone.close();
  await desktop.close();
});

test("a phone can deny the request", async ({ browser }) => {
  const phone = await browser.newContext();
  const desktop = await browser.newContext();
  const phonePage = await phone.newPage();
  const desktopPage = await desktop.newPage();
  await register(phonePage, {
    email: uniqueEmail("qrdeny"),
    password: "qr login pass 1",
    name: "Qr Deny",
  });
  await expect(phonePage).toHaveURL(/\/(onboarding|dashboard)/);

  await desktopPage.goto("/hi/login/qr");
  const qr = desktopPage.locator("img[data-qr-id]");
  await expect(qr).toBeVisible();
  const id = await qr.getAttribute("data-qr-id");

  await phonePage.goto(`/en/qr/${id}`);
  await phonePage.getByRole("button", { name: "Deny" }).click();
  await expect(phonePage.getByText("Request denied")).toBeVisible();
  await expect(desktopPage.getByText("फ़ोन पर अनुरोध अस्वीकार कर दिया गया।")).toBeVisible();
  await expect(desktopPage).toHaveURL(/\/hi\/login\/qr/);

  await phone.close();
  await desktop.close();
});

import { expect, test } from "@playwright/test";

const MAILPIT = "http://localhost:8025/api/v1";

test("public site: exams, legal pages from the footer, Hindi notice, sitemap", async ({
  page,
  request,
}) => {
  await page.goto("/en");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(ld.join()).toContain('"FAQPage"');

  // Exams list → exam page with pattern, FAQ and Course data
  await page.getByRole("contentinfo").getByRole("link", { name: "Exams" }).click();
  await expect(page.getByRole("heading", { name: "Exams we cover" })).toBeVisible();
  await page
    .getByRole("link", { name: /RPSC Programmer/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/en\/exams\/rpsc-programmer$/);
  await expect(page.getByRole("heading", { name: "Exam pattern" })).toBeVisible();
  await expect(page.getByText(/check the latest official notification/)).toBeVisible();
  const faq = page.locator("details").first();
  await faq.locator("summary").click();
  await expect(faq).toHaveAttribute("open", "");
  const examLd = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(examLd.join()).toContain('"Course"');
  expect(examLd.join()).toContain('"BreadcrumbList"');

  // Legal pages are reachable from the footer
  for (const [link, heading] of [
    ["Privacy", "Privacy policy"],
    ["Terms", "Terms of use"],
    ["Refunds", "Refund & cancellation policy"],
  ] as const) {
    await page.getByRole("contentinfo").getByRole("link", { name: link, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page.getByText(/Last updated/)).toBeVisible();
  }
  await expect(page.getByText(/full refund within/)).toBeVisible();

  // Hindi legal page says the English text is binding
  await page.goto("/hi/privacy");
  await expect(page.getByText(/अंग्रेज़ी संस्करण मान्य होगा/)).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/hi\/privacy$/);

  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/en/exams/rpsc-programmer");
  expect(sitemap).toContain("/hi/refund-policy");
  expect(sitemap).not.toContain("/u/");
});

test("contact form sends the message to the support inbox", async ({ page }) => {
  const name = `Kavya ${Date.now().toString(36)}`;
  await page.goto("/en/contact");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill("kavya@example.test");
  await page.getByLabel("Topic").selectOption("payment");
  await page.getByLabel("Message").fill("I paid for the plan but it doesn't show yet.");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByRole("status")).toContainText("We'll reply to kavya@example.test");

  await expect
    .poll(async () => {
      const r = await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`subject:"${name}"`)}`);
      return ((await r.json()) as { messages: unknown[] }).messages.length;
    })
    .toBe(1);
});

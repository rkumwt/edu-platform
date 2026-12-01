import type { Page } from "@playwright/test";

const MAILPIT = "http://localhost:8025/api/v1";

export const uniqueEmail = (tag: string) =>
  `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;

/** Waits for an email in Mailpit and returns the first app link in it. */
export async function linkFromEmail(to: string, path: string, timeoutMs = 15_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const search = (await (
      await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:"${to}"`)}`)
    ).json()) as {
      messages: { ID: string }[];
    };
    for (const m of search.messages) {
      const msg = (await (await fetch(`${MAILPIT}/message/${m.ID}`)).json()) as { Text: string };
      const link = new RegExp(`https?://\\S+${path}\\?token=[\\w-]+`).exec(msg.Text)?.[0];
      if (link) return link;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`No ${path} email for ${to}`);
}

export async function register(
  page: Page,
  opts: { email: string; password: string; name: string; locale?: string },
) {
  await page.goto(`/${opts.locale ?? "en"}/register`);
  await page.getByLabel(/Full name|पूरा नाम/).fill(opts.name);
  await page.getByLabel(/^Email$|^ईमेल$/).fill(opts.email);
  await page.getByLabel(/^Password$|^पासवर्ड$/).fill(opts.password);
  await page.getByRole("button", { name: /Create account|खाता बनाएँ/ }).click();
}

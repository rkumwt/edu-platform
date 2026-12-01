import { LANGUAGES } from "@repo/types";
import { defineRouting } from "next-intl/routing";

/**
 * Every page lives under /en/... or /hi/... ("always" prefix), so each
 * language has its own crawlable URL and hreflang pairs are simple.
 */
export const routing = defineRouting({
  locales: LANGUAGES,
  defaultLocale: "en",
  localePrefix: "always",
});

export type AppLocale = (typeof routing.locales)[number];

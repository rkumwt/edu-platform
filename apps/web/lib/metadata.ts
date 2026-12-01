import type { Metadata } from "next";
import { routing } from "@/i18n/routing";

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

/**
 * Canonical + hreflang alternates for a page that exists in every locale.
 * `path` is without locale, e.g. "/login". Private pages pass index: false.
 */
export function pageMetadata(
  locale: string,
  path: string,
  title: string,
  opts: { index?: boolean } = {},
): Metadata {
  const suffix = path === "/" ? "" : path;
  return {
    title,
    alternates: {
      canonical: `/${locale}${suffix}`,
      languages: {
        ...Object.fromEntries(
          routing.locales.map((l) => [l === "hi" ? "hi-IN" : "en-IN", `/${l}${suffix}`]),
        ),
        "x-default": `/${routing.defaultLocale}${suffix}`,
      },
    },
    robots: opts.index === false ? { index: false, follow: false } : undefined,
  };
}

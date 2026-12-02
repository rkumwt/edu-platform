import type { Metadata } from "next";
import { routing } from "@/i18n/routing";
import { SITE } from "./site";

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

/** Absolute URL for a locale-less path, e.g. ("hi", "/exams") → https://…/hi/exams */
export const absoluteUrl = (locale: string, path: string) =>
  `${SITE_URL}/${locale}${path === "/" ? "" : path}`;

/** hreflang map for a locale-less path (relative; resolved against metadataBase). */
export function languageAlternates(path: string): Record<string, string> {
  const suffix = path === "/" ? "" : path;
  return {
    ...Object.fromEntries(
      routing.locales.map((l) => [l === "hi" ? "hi-IN" : "en-IN", `/${l}${suffix}`]),
    ),
    "x-default": `/${routing.defaultLocale}${suffix}`,
  };
}

/**
 * Canonical + hreflang alternates (+ description and Open Graph) for a page
 * that exists in every locale. `path` is without locale, e.g. "/login".
 * Private pages pass index: false.
 */
export function pageMetadata(
  locale: string,
  path: string,
  title: string,
  opts: { index?: boolean; description?: string } = {},
): Metadata {
  const suffix = path === "/" ? "" : path;
  return {
    title,
    ...(opts.description ? { description: opts.description } : {}),
    alternates: { canonical: `/${locale}${suffix}`, languages: languageAlternates(path) },
    openGraph: {
      type: "website",
      siteName: SITE.name,
      title,
      ...(opts.description ? { description: opts.description } : {}),
      url: `/${locale}${suffix}`,
      locale: locale === "hi" ? "hi_IN" : "en_IN",
      // A page-level openGraph replaces the inherited one, so name the default card here.
      images: [{ url: `/${locale}/opengraph-image`, width: 1200, height: 630, alt: SITE.name }],
    },
    twitter: { card: "summary_large_image" },
    robots: opts.index === false ? { index: false, follow: false } : undefined,
  };
}

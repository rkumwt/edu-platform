import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/metadata";
import { PROTECTED_PREFIXES } from "@/lib/route-access";

/** Private app areas are disallowed; public profiles stay crawlable so their noindex is seen. */
export default function robots(): MetadataRoute.Robots {
  const isProd = process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://");
  const disallow = [
    ...["en", "hi"].flatMap((l) => PROTECTED_PREFIXES.map((p) => `/${l}${p}`)),
    "/*/attempts/",
    "/*/refresh",
    "/*/r/",
    "/*/login",
    "/*/register",
    "/*/forgot-password",
    "/*/reset-password",
    "/*/verify-email",
    "/*/offline",
    "/serwist/",
  ];
  return {
    // Keep non-production deployments (staging, previews) out of search engines.
    rules: isProd
      ? [{ userAgent: "*", allow: "/", disallow }]
      : [{ userAgent: "*", disallow: "/" }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

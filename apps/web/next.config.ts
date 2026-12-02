import { fileURLToPath } from "node:url";
import { withSerwist } from "@serwist/turbopack";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

/** If next/image is used for API-hosted images (public avatars), allow that host. */
const api = new URL(process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1");
const apiImages = {
  protocol: api.protocol.replace(":", "") as "http" | "https",
  hostname: api.hostname,
  port: api.port,
  pathname: `${api.pathname.replace(/\/$/, "")}/files/public/**`,
};

const isProd = process.env.NODE_ENV === "production";

/**
 * Security headers on every response. No full script CSP (Next's inline
 * bootstrap and Razorpay Checkout would need nonces); framing, plugins and
 * base-URL hijacking are locked down instead.
 */
const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Camera: the "Scan QR login" page. Everything else off.
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(), geolocation=(), browsing-topics=(), interest-cohort=()",
  },
  ...(isProd
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
    : []),
];

const nextConfig: NextConfig = {
  // Docker: a self-contained server in .next/standalone (see apps/web/Dockerfile).
  output: "standalone",
  // Monorepo: trace workspace packages from the repo root.
  outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),
  // @repo/ui ships TypeScript source; Next compiles it as part of this app.
  transpilePackages: ["@repo/ui"],
  poweredByHeader: false,
  images: { remotePatterns: [apiImages] },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

// withSerwist keeps esbuild out of the server bundle; the service worker itself
// is built by the route handler at app/serwist/[path]/route.ts.
export default withSerwist(withNextIntl(nextConfig));

import type { NextConfig } from "next";
import { withSerwist } from "@serwist/turbopack";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  // @repo/ui ships TypeScript source; Next compiles it as part of this app.
  transpilePackages: ["@repo/ui"],
  images: {
    // Avatars come from the API (local storage driver) or S3/CDN in production.
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
        port: "4000",
        pathname: "/api/v1/files/public/**",
      },
    ],
  },
};

// withSerwist keeps esbuild out of the server bundle; the service worker itself
// is built by the route handler at app/serwist/[path]/route.ts.
export default withSerwist(withNextIntl(nextConfig));

import type { NextConfig } from "next";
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

export default withNextIntl(nextConfig);

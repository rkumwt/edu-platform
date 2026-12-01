import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @repo/ui ships TypeScript source; Next compiles it as part of this app.
  transpilePackages: ["@repo/ui"],
};

export default nextConfig;

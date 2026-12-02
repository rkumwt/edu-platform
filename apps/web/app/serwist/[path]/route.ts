import { spawnSync } from "node:child_process";
import { createSerwistRoute } from "@serwist/turbopack";

/**
 * Builds and serves the service worker at /serwist/sw.js (Turbopack has no
 * plugin hook, so Serwist uses a static route handler instead). Prerendered
 * at build time; the offline pages are precached alongside Next's assets.
 */
const revision =
  spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf-8" }).stdout?.trim() ||
  crypto.randomUUID();

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute(
  {
    swSrc: "app/sw.ts",
    useNativeEsbuild: true,
    additionalPrecacheEntries: [
      { url: "/en/offline", revision },
      { url: "/hi/offline", revision },
    ],
  },
);

"use client";

import { SerwistProvider } from "@serwist/turbopack/react";

/**
 * Registers /serwist/sw.js. Off in `next dev` (stale caches fight hot reload)
 * unless NEXT_PUBLIC_ENABLE_SW=true, e.g. to try push notifications locally.
 */
const enabled =
  process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_ENABLE_SW === "true";

export function ServiceWorker({ children }: { children: React.ReactNode }) {
  return (
    <SerwistProvider swUrl="/serwist/sw.js" disable={!enabled} reloadOnOnline={false}>
      {children}
    </SerwistProvider>
  );
}

export const serviceWorkerEnabled = enabled;

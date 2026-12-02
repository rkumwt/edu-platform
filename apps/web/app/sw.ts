/// <reference lib="webworker" />
import { defaultCache } from "@serwist/turbopack/worker";
import type { PrecacheEntry, RuntimeCaching, SerwistGlobalConfig } from "serwist";
import { NetworkOnly, Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

/** Signed-in pages: never cached, so nothing personal survives a logout on a shared phone. */
const PRIVATE_PAGE =
  /^\/(?:en|hi)\/(?:dashboard|profile|settings|onboarding|tests|attempts|results|notes|files|checkout|qr|scan|refresh)(?:\/|$)/;

const privacyRules: RuntimeCaching[] = [
  // The API lives on another origin (api.<domain>): its JSON is per-user. Only
  // images and fonts from other origins may be cached (default rules below).
  {
    matcher: ({ sameOrigin, request }) =>
      !sameOrigin && request.destination !== "image" && request.destination !== "font",
    handler: new NetworkOnly(),
  },
  {
    matcher: ({ sameOrigin, url }) => sameOrigin && PRIVATE_PAGE.test(url.pathname),
    handler: new NetworkOnly(),
  },
];

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [...privacyRules, ...defaultCache],
  fallbacks: {
    entries: [
      {
        url: "/hi/offline",
        matcher: ({ request }) =>
          request.destination === "document" && new URL(request.url).pathname.startsWith("/hi"),
      },
      { url: "/en/offline", matcher: ({ request }) => request.destination === "document" },
    ],
  },
});

serwist.addEventListeners();

// ---- Web Push ----

interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

self.addEventListener("push", (event) => {
  let data: PushPayload;
  try {
    data = event.data?.json() as PushPayload;
  } catch {
    return;
  }
  if (!data?.title) return;
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      tag: data.tag,
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-72.png",
      data: { url: data.url },
    }),
  );
});

/** Same-site paths only; focus an open tab if there is one. */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const raw = (event.notification.data as { url?: string } | null)?.url;
  const path = raw && /^\/(?!\/)/.test(raw) ? raw : "/";
  const target = new URL(path, self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const existing = windows.find((w) => w.url === target) ?? windows[0];
      if (existing) {
        await existing.focus();
        if (existing.url !== target) await existing.navigate(target);
        return;
      }
      await self.clients.openWindow(target);
    })(),
  );
});

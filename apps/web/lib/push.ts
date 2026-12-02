"use client";

import type { PushStatusDto } from "@repo/types";
import { api } from "@/lib/api/client";

export type PushSupport =
  | "supported"
  /** No Push API (old browser, or iOS Safari outside an installed home-screen app). */
  | "unsupported"
  /** iOS: push only works once the site is added to the home screen. */
  | "needs-install"
  /** The service worker isn't registered (dev server without NEXT_PUBLIC_ENABLE_SW). */
  | "no-service-worker";

export function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIos(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent);
}

export async function pushSupport(): Promise<PushSupport> {
  if (!("serviceWorker" in navigator)) return "unsupported";
  if (!("PushManager" in window) || !("Notification" in window)) {
    return isIos() && !isStandalone() ? "needs-install" : "unsupported";
  }
  const reg = await navigator.serviceWorker.getRegistration("/");
  return reg ? "supported" : "no-service-worker";
}

/** VAPID keys are base64url; PushManager wants the raw bytes. */
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/**
 * Asks for permission (must run from a click), subscribes this browser with
 * our VAPID key and saves the subscription. Returns the permission result.
 */
export async function enablePush(): Promise<NotificationPermission> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission;
  const status = await api<PushStatusDto>("/public/push/status");
  if (!status.enabled || !status.publicKey) throw new Error("PUSH_DISABLED");
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  // A subscription made with an old key can't receive our messages: replace it.
  const wanted = keyBytes(status.publicKey);
  const existing = sub?.options.applicationServerKey;
  if (sub && existing && !sameBytes(new Uint8Array(existing), wanted)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wanted });
  await api("/me/push/subscriptions", { method: "POST", body: sub.toJSON() as never });
  return permission;
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await api("/me/push/unsubscribe", { method: "POST", body: { endpoint: sub.endpoint } });
  await sub.unsubscribe();
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

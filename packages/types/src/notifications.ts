import { z } from "zod";

// ---- Web Push ----

/** What the browser's PushSubscription.toJSON() gives us. */
export const pushSubscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https?$/ }).max(1000),
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
});
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;

export const unsubscribePushSchema = z.object({ endpoint: z.string().min(1).max(1000) });

/** Reminder categories a user can turn off. Admin announcements are one too. */
export const NOTIFICATION_CATEGORIES = [
  "announcements",
  "testReminders",
  "planExpiry",
  "pointsExpiry",
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export const notificationPreferencesSchema = z.object({
  announcements: z.boolean(),
  testReminders: z.boolean(),
  planExpiry: z.boolean(),
  pointsExpiry: z.boolean(),
});
export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  announcements: true,
  testReminders: true,
  planExpiry: true,
  pointsExpiry: true,
};

/** Payload the service worker shows. `url` is a same-site path to open on click. */
export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

/** Same-site path only: never let a notification open another site. */
const sitePath = z
  .string()
  .trim()
  .max(300)
  .regex(/^\/(?!\/)[^\s]*$/, { message: "must be a path on this site, e.g. /en/pricing" });

export const NOTIFICATION_AUDIENCES = ["all", "exam"] as const;
export type NotificationAudience = (typeof NOTIFICATION_AUDIENCES)[number];

export const sendNotificationSchema = z
  .object({
    title: z.string().trim().min(3).max(80),
    body: z.string().trim().min(3).max(240),
    url: sitePath.optional().or(z.literal("").transform(() => undefined)),
    audience: z.enum(NOTIFICATION_AUDIENCES),
    examId: z.uuid().optional(),
  })
  .refine((v) => v.audience !== "exam" || Boolean(v.examId), {
    path: ["examId"],
    message: "Choose an exam",
  });
export type SendNotificationInput = z.infer<typeof sendNotificationSchema>;

export interface PushStatusDto {
  /** False when the server has no VAPID keys configured. */
  enabled: boolean;
  publicKey: string | null;
}

export interface NotificationPreferencesDto extends NotificationPreferences {
  /** How many browsers/devices of this user are subscribed. */
  devices: number;
}

export interface AdminNotificationDto {
  id: string;
  title: string;
  body: string;
  url: string | null;
  audience: NotificationAudience;
  exam: { id: string; name: string } | null;
  status: "queued" | "sending" | "sent";
  recipients: number;
  delivered: number;
  failed: number;
  sentBy: { id: string; name: string } | null;
  createdAt: string;
  completedAt: string | null;
}

// ---- QR login ----

/** Seconds a desktop QR code stays valid before the page asks for a new one. */
export const QR_LOGIN_TTL_SEC = 60;

/** 32 random bytes, base64url. */
export const qrIdSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const qrExchangeSchema = z.object({
  id: qrIdSchema,
  code: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});
export type QrExchangeInput = z.infer<typeof qrExchangeSchema>;

/** Shown on the phone before approving, so the user can spot a phishing attempt. */
export interface QrLoginRequestDto {
  id: string;
  browser: string;
  os: string;
  ip: string | null;
  requestedAt: string;
  expiresAt: string;
}

/** Socket.IO events on the /qr-login namespace (server → desktop). */
export interface QrServerEvents {
  "qr:code": (p: { id: string; svg: string; expiresAt: string }) => void;
  "qr:scanned": () => void;
  "qr:approved": (p: { id: string; code: string }) => void;
  "qr:rejected": () => void;
  "qr:error": (p: { code: "RATE_LIMITED" | "INTERNAL_ERROR" }) => void;
}

/** Desktop → server. */
export interface QrClientEvents {
  "qr:new": () => void;
}

/** Very small UA summary ("Chrome on Windows"). Good enough for a confirmation screen. */
export function describeUserAgent(ua: string | null | undefined): { browser: string; os: string } {
  const s = ua ?? "";
  const browser = /Edg\//.test(s)
    ? "Edge"
    : /OPR\/|Opera/.test(s)
      ? "Opera"
      : /SamsungBrowser/.test(s)
        ? "Samsung Internet"
        : /Firefox\//.test(s)
          ? "Firefox"
          : /Chrome\/|CriOS/.test(s)
            ? "Chrome"
            : /Safari\//.test(s)
              ? "Safari"
              : "Unknown browser";
  const os = /Windows/.test(s)
    ? "Windows"
    : /Android/.test(s)
      ? "Android"
      : /iPhone|iPad|iPod/.test(s)
        ? "iOS"
        : /Mac OS X|Macintosh/.test(s)
          ? "macOS"
          : /CrOS/.test(s)
            ? "ChromeOS"
            : /Linux/.test(s)
              ? "Linux"
              : "Unknown OS";
  return { browser, os };
}

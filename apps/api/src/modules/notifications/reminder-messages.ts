import { type Language, type PushPayload } from "@repo/types";

/** Times in reminders are Rajasthan time, whatever the server's timezone. */
function istTime(d: Date, lang: Language): string {
  return new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

export function testOpeningMessage(
  lang: Language,
  test: { id: string; title: string; availableFrom: Date },
): PushPayload {
  const when = istTime(test.availableFrom, lang);
  return lang === "hi"
    ? {
        title: "नया मॉक टेस्ट जल्द खुलेगा",
        body: `${test.title} — ${when} से शुरू`,
        url: `/hi/tests/${test.id}`,
        tag: `test-${test.id}`,
      }
    : {
        title: "A new mock test opens soon",
        body: `${test.title} opens ${when}`,
        url: `/en/tests/${test.id}`,
        tag: `test-${test.id}`,
      };
}

export function planExpiryMessage(
  lang: Language,
  plan: { subscriptionId: string; planName: string; endsAt: Date },
): PushPayload {
  const when = istTime(plan.endsAt, lang);
  return lang === "hi"
    ? {
        title: "आपका प्लान समाप्त होने वाला है",
        body: `${plan.planName} ${when} को समाप्त होगा। तैयारी जारी रखने के लिए रिन्यू करें।`,
        url: "/hi/pricing",
        tag: `plan-${plan.subscriptionId}`,
      }
    : {
        title: "Your plan is ending soon",
        body: `${plan.planName} ends ${when}. Renew to keep practising.`,
        url: "/en/pricing",
        tag: `plan-${plan.subscriptionId}`,
      };
}

export function pointsExpiryMessage(
  lang: Language,
  points: { total: number; soonest: Date },
): PushPayload {
  const when = istTime(points.soonest, lang);
  return lang === "hi"
    ? {
        title: "आपके पॉइंट्स समाप्त होने वाले हैं",
        body: `${points.total} पॉइंट्स ${when} से समाप्त होने लगेंगे। प्लान खरीदते समय इनका उपयोग करें।`,
        url: "/hi/dashboard/points",
        tag: "points-expiry",
      }
    : {
        title: "Your points are expiring",
        body: `${points.total} points start expiring ${when}. Use them on your next plan.`,
        url: "/en/dashboard/points",
        tag: "points-expiry",
      };
}

"use client";

import { Button } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";
import { Download, Share, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";
import { isIos, isStandalone } from "@/lib/push";

/** Chrome/Edge/Samsung fire this when the site can be installed. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "pwa-install-dismissed-at";
const DISMISS_DAYS = 30;

function recentlyDismissed(): boolean {
  const at = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
  return Date.now() - at < DISMISS_DAYS * 86_400_000;
}

const noSubscribe = () => () => {};

/**
 * "Install the app" card. Uses the browser's install prompt where there is
 * one; on iPhone/iPad (no prompt API) explains Share → Add to Home Screen.
 * Hidden once installed, or for 30 days after "Not now".
 */
export function InstallPrompt() {
  const t = useTranslations("Install");
  const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [hidden, setHidden] = useState(false);
  // Read once on the client; the server render never shows the card.
  const eligible = useSyncExternalStore(
    noSubscribe,
    () => !isStandalone() && !recentlyDismissed(),
    () => false,
  );
  const ios = useSyncExternalStore(noSubscribe, isIos, () => false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault(); // we show our own button instead of the mini-infobar
      setEvent(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setHidden(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (hidden || !eligible || (!event && !ios)) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setHidden(true);
  };
  const install = async () => {
    if (!event) return;
    await event.prompt();
    const { outcome } = await event.userChoice;
    setEvent(null);
    if (outcome === "accepted") setHidden(true);
  };

  return (
    <Card role="region" aria-label={t("title")}>
      <CardContent className="flex items-start gap-3 py-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- tiny static icon */}
        <img src="/icons/icon-192.png" alt="" width={40} height={40} className="rounded-lg" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{t("title")}</p>
          <p className="text-sm text-muted-foreground">
            {event
              ? t("body")
              : t.rich("iosBody", {
                  share: () => <Share className="inline size-4" aria-label="Share" />,
                })}
          </p>
          {event ? (
            <Button size="sm" className="mt-3" onClick={install}>
              <Download /> {t("install")}
            </Button>
          ) : null}
        </div>
        <Button variant="ghost" size="icon" onClick={dismiss} aria-label={t("notNow")}>
          <X />
        </Button>
      </CardContent>
    </Card>
  );
}

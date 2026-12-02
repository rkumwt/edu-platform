"use client";

import {
  NOTIFICATION_CATEGORIES,
  type NotificationCategory,
  type NotificationPreferences,
  type NotificationPreferencesDto,
  type PushStatusDto,
} from "@repo/types";
import { Button } from "@repo/ui/components/button";
import { Skeleton } from "@repo/ui/components/skeleton";
import { toast } from "@repo/ui/components/sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellOff, BellRing } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import {
  currentSubscription,
  disablePush,
  enablePush,
  pushSupport,
  type PushSupport,
} from "@/lib/push";
import { useErrorMessage } from "@/lib/use-error-message";
import { Section } from "./section";

type DeviceState = PushSupport | "loading" | "denied" | "on" | "off";

/** Can this browser get push, and is it subscribed right now? */
async function readDeviceState(): Promise<DeviceState> {
  const support = await pushSupport();
  if (support !== "supported") return support;
  if (Notification.permission === "denied") return "denied";
  return (await currentSubscription()) ? "on" : "off";
}

export function NotificationsSection() {
  const t = useTranslations("Notifications");
  const qc = useQueryClient();
  const toMessage = useErrorMessage();
  const [device, setDevice] = useState<DeviceState>("loading");
  const [busy, setBusy] = useState(false);

  const status = useQuery({
    queryKey: ["push-status"],
    queryFn: () => api<PushStatusDto>("/public/push/status"),
    staleTime: Infinity,
  });
  const prefs = useQuery({
    queryKey: ["notification-prefs"],
    queryFn: () => api<NotificationPreferencesDto>("/me/notifications/preferences"),
  });

  async function refreshDevice() {
    setDevice(await readDeviceState());
  }
  useEffect(() => {
    let alive = true;
    void readDeviceState().then((next) => alive && setDevice(next));
    return () => {
      alive = false;
    };
  }, []);

  const save = useMutation({
    mutationFn: (next: NotificationPreferences) =>
      api<NotificationPreferencesDto>("/me/notifications/preferences", {
        method: "PUT",
        body: next,
      }),
    onSuccess: (data) => qc.setQueryData(["notification-prefs"], data),
    onError: (err) => toast.error(toMessage(err)),
  });
  const test = useMutation({
    mutationFn: () => api("/me/push/test", { method: "POST" }),
    onSuccess: () => toast.success(t("testSent")),
    onError: (err) => toast.error(toMessage(err)),
  });

  async function toggleDevice() {
    setBusy(true);
    try {
      if (device === "on") {
        await disablePush();
        toast.success(t("disabled"));
      } else {
        const permission = await enablePush();
        if (permission === "granted") toast.success(t("enabled"));
        else toast.error(t("permissionDenied"));
      }
      await qc.invalidateQueries({ queryKey: ["notification-prefs"] });
    } catch (err) {
      toast.error(toMessage(err));
    } finally {
      setBusy(false);
      await refreshDevice();
    }
  }

  const serverOff = status.data && !status.data.enabled;
  const hint =
    device === "needs-install"
      ? t("iosInstall")
      : device === "unsupported"
        ? t("unsupported")
        : device === "no-service-worker"
          ? t("noServiceWorker")
          : device === "denied"
            ? t("blocked")
            : null;

  return (
    <Section id="notifications" title={t("title")} description={t("description")}>
      {device === "loading" || status.isPending ? (
        <Skeleton className="h-10" />
      ) : serverOff ? (
        <p className="text-sm text-muted-foreground">{t("serverOff")}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {device === "on" || device === "off" ? (
            <Button
              variant={device === "on" ? "outline" : "default"}
              onClick={toggleDevice}
              disabled={busy}
            >
              {device === "on" ? <BellOff /> : <BellRing />}
              {device === "on" ? t("turnOff") : t("turnOn")}
            </Button>
          ) : null}
          {device === "on" ? (
            <Button variant="ghost" onClick={() => test.mutate()} disabled={test.isPending}>
              {t("sendTest")}
            </Button>
          ) : null}
          <p className="text-sm text-muted-foreground" role="status">
            {hint ??
              (device === "on"
                ? t("onThisDevice", { count: prefs.data?.devices ?? 1 })
                : t("offThisDevice"))}
          </p>
        </div>
      )}

      <fieldset className="grid gap-3" disabled={!prefs.data || save.isPending}>
        <legend className="mb-2 text-sm font-medium">{t("categories")}</legend>
        {NOTIFICATION_CATEGORIES.map((key: NotificationCategory) => (
          <label key={key} className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-foreground"
              checked={prefs.data?.[key] ?? true}
              onChange={(e) => {
                if (!prefs.data) return;
                const { devices: _devices, ...current } = prefs.data;
                save.mutate({ ...current, [key]: e.target.checked });
              }}
            />
            <span>
              <span className="font-medium">{t(`category.${key}.label`)}</span>
              <span className="block text-muted-foreground">{t(`category.${key}.hint`)}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </Section>
  );
}

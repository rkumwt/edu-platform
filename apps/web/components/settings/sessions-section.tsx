"use client";

import type { SessionInfo } from "@repo/types";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Skeleton } from "@repo/ui/components/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Monitor, Smartphone } from "lucide-react";
import { useFormatter, useLocale, useNow, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { toast } from "@repo/ui/components/sonner";
import { api } from "@/lib/api/client";
import { useErrorMessage } from "@/lib/use-error-message";
import { Section } from "./section";

/** Short, human device label from a user-agent string (no external library). */
export function describeUserAgent(ua: string | null): { label: string | null; mobile: boolean } {
  if (!ua) return { label: null, mobile: false };
  const mobile = /Mobile|Android|iPhone|iPad/i.test(ua);
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Firefox\//.test(ua)
          ? "Firefox"
          : /Safari\//.test(ua)
            ? "Safari"
            : null;
  const os = /Android/.test(ua)
    ? "Android"
    : /iPhone|iPad/.test(ua)
      ? "iOS"
      : /Mac OS X/.test(ua)
        ? "macOS"
        : /Windows/.test(ua)
          ? "Windows"
          : /Linux/.test(ua)
            ? "Linux"
            : null;
  const label = [browser, os].filter(Boolean).join(" · ");
  return { label: label || ua.slice(0, 40), mobile };
}

export function SessionsSection() {
  const t = useTranslations("Settings");
  const format = useFormatter();
  // Explicit clock for relative times (re-renders every minute).
  const now = useNow({ updateInterval: 60_000 });
  const locale = useLocale();
  const router = useRouter();
  const qc = useQueryClient();
  const toMessage = useErrorMessage();
  const sessions = useQuery({
    queryKey: ["sessions"],
    queryFn: () => api<SessionInfo[]>("/auth/sessions"),
  });

  const revoke = useMutation({
    mutationFn: (id: string) => api(`/auth/sessions/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["sessions"] }),
    onError: (err) => toast.error(toMessage(err)),
  });
  const logoutAll = useMutation({
    mutationFn: () => api("/auth/logout-all", { method: "POST" }),
    onSuccess: () => {
      qc.clear();
      router.replace(`/${locale}/login`);
      router.refresh();
    },
    onError: (err) => toast.error(toMessage(err)),
  });

  return (
    <Section title={t("sessions")} description={t("sessionsHint")}>
      {sessions.isPending ? (
        <Skeleton className="h-16" />
      ) : (
        <ul className="divide-y rounded-md border">
          {(sessions.data ?? []).map((s) => {
            const device = describeUserAgent(s.userAgent);
            const Icon = device.mobile ? Smartphone : Monitor;
            return (
              <li key={s.id} className="flex items-center gap-3 p-3">
                <Icon className="size-5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {device.label ?? t("unknownDevice")}{" "}
                    {s.current ? <Badge variant="secondary">{t("thisDevice")}</Badge> : null}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("lastActive", { time: format.relativeTime(new Date(s.lastUsedAt), now) })}
                    {s.ip ? ` · ${s.ip}` : ""}
                  </p>
                </div>
                {!s.current ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={revoke.isPending}
                    onClick={() => revoke.mutate(s.id)}
                  >
                    {t("revoke")}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      <Button
        variant="outline"
        size="sm"
        className="justify-self-start"
        disabled={logoutAll.isPending}
        onClick={() => logoutAll.mutate()}
      >
        {t("logoutAll")}
      </Button>
    </Section>
  );
}

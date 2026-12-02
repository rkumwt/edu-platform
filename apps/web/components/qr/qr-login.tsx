"use client";

import type { MeDto, QrClientEvents, QrServerEvents } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Loader2, RefreshCw, Smartphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { useSetMe } from "@/hooks/use-me";
import { api } from "@/lib/api/client";
import { PUBLIC_API_URL } from "@/lib/api/config";
import { useErrorMessage } from "@/lib/use-error-message";

type State =
  | { kind: "connecting" }
  | { kind: "ready"; id: string; svg: string; expiresAt: number }
  | { kind: "scanned" }
  | { kind: "signing-in" }
  | { kind: "rejected" }
  | { kind: "paused" }
  | { kind: "error"; message: string };

/** Stop refreshing after this many unscanned codes (~5 min) until the user asks again. */
const MAX_AUTO_REFRESH = 5;

/**
 * Desktop half of QR login: shows a code that changes every 60s. When the
 * phone approves, the server sends a one-time code over the socket and we
 * swap it for this browser's own session (cookies set by that response).
 */
export function QrLogin({ next }: { next: string }) {
  const t = useTranslations("QrLogin");
  const router = useRouter();
  const setMe = useSetMe();
  const toMessage = useErrorMessage();
  const [state, setState] = useState<State>({ kind: "connecting" });
  const [secondsLeft, setSecondsLeft] = useState(0);
  const socketRef = useRef<Socket<QrServerEvents, QrClientEvents> | null>(null);
  const refreshes = useRef(0);
  // Latest translations/router for the socket callbacks. The socket itself is
  // opened once per mount: these change identity on every render.
  const deps = useRef({ next, router, setMe, t, toMessage });
  useEffect(() => {
    deps.current = { next, router, setMe, t, toMessage };
  });

  /** Opens the socket; every state change happens in its event callbacks. */
  const open = useCallback(() => {
    socketRef.current?.disconnect();
    refreshes.current = 0;
    const socket: Socket<QrServerEvents, QrClientEvents> = io(
      `${new URL(PUBLIC_API_URL).origin}/qr-login`,
      { path: "/api/socket.io", transports: ["websocket", "polling"], reconnection: false },
    );
    socketRef.current = socket;
    socket.on("qr:code", ({ id, svg, expiresAt }) =>
      setState({ kind: "ready", id, svg, expiresAt: new Date(expiresAt).getTime() }),
    );
    socket.on("qr:scanned", () => setState({ kind: "scanned" }));
    socket.on("qr:rejected", () => setState({ kind: "rejected" }));
    socket.on("qr:error", ({ code }) => {
      const { t } = deps.current;
      setState({
        kind: "error",
        message: code === "RATE_LIMITED" ? t("rateLimited") : t("failed"),
      });
    });
    socket.on("connect_error", () =>
      setState({ kind: "error", message: deps.current.t("failed") }),
    );
    socket.on("qr:approved", async ({ id, code }) => {
      const { next, router, setMe, toMessage } = deps.current;
      setState({ kind: "signing-in" });
      try {
        setMe(await api<MeDto>("/auth/qr/exchange", { body: { id, code }, noRefresh: true }));
        socket.disconnect();
        router.replace(next);
        router.refresh();
      } catch (err) {
        setState({ kind: "error", message: toMessage(err) });
      }
    });
  }, []);

  useEffect(() => {
    open();
    return () => {
      socketRef.current?.disconnect();
    };
  }, [open]);

  const connect = () => {
    setState({ kind: "connecting" });
    open();
  };

  // Countdown, then ask for a fresh code (or pause after a few).
  useEffect(() => {
    if (state.kind !== "ready") return;
    const tick = () => {
      const left = Math.max(0, Math.round((state.expiresAt - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left > 0) return;
      if (++refreshes.current >= MAX_AUTO_REFRESH) {
        socketRef.current?.disconnect();
        setState({ kind: "paused" });
      } else {
        socketRef.current?.emit("qr:new");
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [state]);

  const retry = () => {
    if (socketRef.current?.connected && state.kind === "rejected") {
      refreshes.current = 0;
      socketRef.current.emit("qr:new");
      setState({ kind: "connecting" });
    } else {
      connect();
    }
  };

  return (
    <div className="grid gap-4">
      <div className="mx-auto grid size-56 place-items-center rounded-lg border bg-white p-2">
        {state.kind === "ready" ? (
          // eslint-disable-next-line @next/next/no-img-element -- server-generated SVG data URL
          <img
            src={`data:image/svg+xml;utf8,${encodeURIComponent(state.svg)}`}
            alt={t("qrAlt")}
            width={208}
            height={208}
            data-qr-id={state.id}
          />
        ) : state.kind === "connecting" ? (
          <Skeleton className="size-52" />
        ) : state.kind === "scanned" || state.kind === "signing-in" ? (
          <div className="grid justify-items-center gap-2 p-4 text-center text-sm text-neutral-700">
            {state.kind === "scanned" ? (
              <Smartphone className="size-8" aria-hidden />
            ) : (
              <Loader2 className="size-8 animate-spin" aria-hidden />
            )}
            {state.kind === "scanned" ? t("scanned") : t("signingIn")}
          </div>
        ) : (
          <div className="grid justify-items-center gap-3 p-4 text-center text-sm text-neutral-700">
            <p>
              {state.kind === "rejected"
                ? t("rejected")
                : state.kind === "paused"
                  ? t("paused")
                  : state.message}
            </p>
            <Button size="sm" variant="outline" onClick={retry}>
              <RefreshCw /> {t("reload")}
            </Button>
          </div>
        )}
      </div>
      <p className="text-center text-sm text-muted-foreground" role="status" aria-live="polite">
        {state.kind === "ready" ? t("expiresIn", { seconds: secondsLeft }) : " "}
      </p>
      <ol className="grid list-decimal gap-1 pl-5 text-sm text-muted-foreground">
        <li>{t("step1")}</li>
        <li>{t("step2")}</li>
        <li>{t("step3")}</li>
      </ol>
    </div>
  );
}

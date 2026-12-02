"use client";

import { qrIdSchema } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import { Camera } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

/** Chromium's built-in barcode reader (Android Chrome, Edge, Samsung). No library needed. */
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
declare global {
  interface Window {
    BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
  }
}

/** Accepts only our own approve links: <this site>/[en|hi/]qr/<id>. */
export function qrIdFromScan(value: string, origin: string): string | null {
  try {
    const url = new URL(value);
    if (url.origin !== origin) return null;
    const id = /^\/(?:(?:en|hi)\/)?qr\/([^/]+)\/?$/.exec(url.pathname)?.[1];
    return id && qrIdSchema.safeParse(id).success ? id : null;
  } catch {
    return null;
  }
}

type State = "idle" | "scanning" | "denied" | "foreign";

const noSubscribe = () => () => {};
const canScan = () => Boolean(window.BarcodeDetector && navigator.mediaDevices?.getUserMedia);

export function QrScanner() {
  const t = useTranslations("QrScan");
  const locale = useLocale();
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [state, setState] = useState<State>("idle");
  const supported = useSyncExternalStore(noSubscribe, canScan, () => true);

  useEffect(() => () => stream.current?.getTracks().forEach((track) => track.stop()), []);

  async function start() {
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
    } catch {
      setState("denied");
      return;
    }
    const el = video.current!;
    el.srcObject = stream.current;
    await el.play();
    setState("scanning");
    const detector = new window.BarcodeDetector!({ formats: ["qr_code"] });
    const loop = async () => {
      if (!stream.current?.active) return;
      try {
        const [hit] = await detector.detect(el);
        if (hit) {
          const id = qrIdFromScan(hit.rawValue, window.location.origin);
          if (id) {
            stream.current.getTracks().forEach((track) => track.stop());
            router.push(`/${locale}/qr/${id}`);
            return;
          }
          setState("foreign");
        }
      } catch {
        // frame not ready yet
      }
      setTimeout(loop, 250);
    };
    void loop();
  }

  return (
    <div className="grid gap-4">
      <div className="relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-lg border bg-black">
        <video
          ref={video}
          className="size-full object-cover"
          muted
          playsInline
          aria-label={t("camera")}
        />
        {state === "scanning" || state === "foreign" ? (
          <div className="pointer-events-none absolute inset-10 rounded-lg border-4 border-white/80" />
        ) : null}
        {state === "idle" && supported ? (
          <div className="absolute inset-0 grid place-items-center">
            <Button onClick={start}>
              <Camera /> {t("start")}
            </Button>
          </div>
        ) : null}
      </div>
      <p className="text-center text-sm text-muted-foreground" role="status">
        {!supported
          ? t("unsupported")
          : state === "denied"
            ? t("denied")
            : state === "foreign"
              ? t("foreign")
              : t("hint")}
      </p>
    </div>
  );
}

"use client";

import type { OptionKey } from "@repo/types";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api/client";

export type SaveState = "saved" | "saving" | "error";

/**
 * Collects answer changes and PUTs them (only the changed ones) 800 ms after
 * the last click, retrying every 5 s while offline. `flush()` sends whatever
 * is pending right away (used before submit and when the tab is hidden).
 */
export function useAutosave(attemptId: string) {
  const pending = useRef<Record<string, OptionKey | null>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef<Promise<void> | null>(null);
  const [state, setState] = useState<SaveState>("saved");
  // Lets the retry timer call the latest flush without flush referencing itself.
  const flushRef = useRef<() => Promise<void>>(async () => {});

  const flush = useCallback(async (): Promise<void> => {
    if (timer.current) clearTimeout(timer.current);
    if (inFlight.current) await inFlight.current;
    const batch = pending.current;
    if (Object.keys(batch).length === 0) return;
    pending.current = {};
    setState("saving");
    inFlight.current = api(`/attempts/${attemptId}/answers`, {
      method: "PUT",
      body: { answers: batch },
    })
      .then(() => setState(Object.keys(pending.current).length ? "saving" : "saved"))
      .catch((err: { code?: string }) => {
        if (err.code === "ATTEMPT_CLOSED") return; // time's up: submit handles it
        pending.current = { ...batch, ...pending.current }; // keep for retry
        setState("error");
        timer.current = setTimeout(() => void flushRef.current(), 5000);
      })
      .finally(() => {
        inFlight.current = null;
      });
    await inFlight.current;
  }, [attemptId]);

  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  const queue = useCallback(
    (questionId: string, value: OptionKey | null) => {
      pending.current[questionId] = value;
      setState("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 800);
    },
    [flush],
  );

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [flush]);

  return { queue, flush, state };
}

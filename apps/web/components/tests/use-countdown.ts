"use client";

import { useEffect, useState } from "react";

/**
 * Seconds left until `deadline`, corrected for the device clock being off:
 * `serverNow` (sent by the API) vs local time gives the offset. Ticks every
 * second; the server is still the authority on the deadline.
 */
export function useCountdown(deadline: string, serverNow: string): number {
  const [offset] = useState(() => new Date(serverNow).getTime() - Date.now());
  const compute = () =>
    Math.max(0, Math.floor((new Date(deadline).getTime() - (Date.now() + offset)) / 1000));
  const [left, setLeft] = useState(compute);
  useEffect(() => {
    const id = setInterval(() => setLeft(compute()), 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deadline, offset]);
  return left;
}

export function formatClock(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

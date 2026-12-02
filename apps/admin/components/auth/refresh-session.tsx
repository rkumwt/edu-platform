"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { refreshAdminSession } from "@/lib/api";
import { safeNext } from "@/lib/safe-path";

export function RefreshSession() {
  const router = useRouter();
  const params = useSearchParams();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const next = safeNext(params.get("next"));
    void refreshAdminSession().then((ok) => {
      router.replace(ok ? next : `/login?next=${encodeURIComponent(next)}`);
      router.refresh();
    });
  }, [params, router]);
  return <p className="text-center text-sm text-muted-foreground">Restoring your session…</p>;
}

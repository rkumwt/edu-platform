"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { setSessionExpiredHandler } from "@/lib/api/client";

/** When a silent refresh fails, drop cached user data and go to login. */
export function AuthEvents() {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();

  useEffect(() => {
    setSessionExpiredHandler(() => {
      queryClient.clear();
      router.replace({ pathname: "/login", query: { next: pathname } });
    });
  }, [router, pathname, queryClient]);

  return null;
}

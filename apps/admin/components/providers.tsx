"use client";

import { Toaster } from "@repo/ui/components/sonner";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { setSessionExpiredHandler } from "@/lib/api";

function SessionExpiry() {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  useEffect(() => {
    setSessionExpiredHandler(() => {
      qc.clear();
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    });
  }, [router, pathname, qc]);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: false } },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <SessionExpiry />
      {children}
      <Toaster richColors position="top-center" />
    </QueryClientProvider>
  );
}

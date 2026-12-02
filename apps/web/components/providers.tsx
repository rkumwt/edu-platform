"use client";

import { Toaster } from "@repo/ui/components/sonner";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { AuthEvents } from "./auth-events";
import { ServiceWorker } from "./pwa/service-worker";

export function Providers({ children }: { children: React.ReactNode }) {
  // One QueryClient per browser tab (useState keeps it across re-renders,
  // and it's never shared between users on the server).
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <ServiceWorker>
        <AuthEvents />
        {children}
        <Toaster richColors position="top-center" />
      </ServiceWorker>
    </QueryClientProvider>
  );
}

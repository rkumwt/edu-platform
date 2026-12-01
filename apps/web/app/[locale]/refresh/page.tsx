import type { Metadata } from "next";
import { Suspense } from "react";
import { RefreshSession } from "@/components/auth/refresh-session";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function RefreshPage() {
  // useSearchParams needs a Suspense boundary on prerendered pages.
  return (
    <Suspense>
      <RefreshSession />
    </Suspense>
  );
}

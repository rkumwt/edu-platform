import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutResult } from "@/components/checkout/checkout-result";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Page() {
  return (
    <>
      <SiteHeader />
      <main className="px-4 py-12">
        <Suspense>
          <CheckoutResult kind="success" />
        </Suspense>
      </main>
    </>
  );
}

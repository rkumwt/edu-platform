import type { Metadata } from "next";
import { RefundsPage } from "@/components/commerce/refunds-page";

export const metadata: Metadata = { title: "Refunds" };
export default function Page() {
  return <RefundsPage />;
}

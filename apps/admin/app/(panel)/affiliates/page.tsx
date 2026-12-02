import type { Metadata } from "next";
import { AffiliatesPage } from "@/components/rewards/affiliates-page";

export const metadata: Metadata = { title: "Affiliates" };
export default function Page() {
  return <AffiliatesPage />;
}

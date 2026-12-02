import type { Metadata } from "next";
import { SubscriptionsPage } from "@/components/commerce/subscriptions-page";

export const metadata: Metadata = { title: "Subscriptions" };
export default function Page() {
  return <SubscriptionsPage />;
}

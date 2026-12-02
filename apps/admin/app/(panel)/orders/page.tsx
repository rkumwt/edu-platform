import type { Metadata } from "next";
import { OrdersList } from "@/components/commerce/orders-pages";

export const metadata: Metadata = { title: "Orders" };
export default function Page() {
  return <OrdersList />;
}

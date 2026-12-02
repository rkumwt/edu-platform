import type { Metadata } from "next";
import { PointsPage } from "@/components/rewards/points-page";

export const metadata: Metadata = { title: "Points" };
export default function Page() {
  return <PointsPage />;
}

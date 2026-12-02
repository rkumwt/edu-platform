import type { Metadata } from "next";
import { LeaderboardsPage } from "@/components/leaderboards/leaderboards-page";

export const metadata: Metadata = { title: "Leaderboards" };
export default function Page() {
  return <LeaderboardsPage />;
}

import type { Metadata } from "next";
import { RewardSettingsPage } from "@/components/rewards/settings-page";

export const metadata: Metadata = { title: "Referral & points settings" };
export default function Page() {
  return <RewardSettingsPage />;
}

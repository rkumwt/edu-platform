import type { Metadata } from "next";
import { SetupTwoFactor } from "@/components/auth/setup-2fa";

export const metadata: Metadata = { title: "Set up 2FA" };

export default function SetupPage() {
  return <SetupTwoFactor />;
}

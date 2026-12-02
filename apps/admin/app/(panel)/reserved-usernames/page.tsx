import type { Metadata } from "next";
import { ReservedUsernamesPage } from "@/components/users/reserved-usernames-page";

export const metadata: Metadata = { title: "Reserved usernames" };
export default function Page() {
  return <ReservedUsernamesPage />;
}

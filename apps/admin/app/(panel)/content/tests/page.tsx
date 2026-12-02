import type { Metadata } from "next";
import { TestsPage } from "@/components/content/tests-page";

export const metadata: Metadata = { title: "Tests" };
export default function Page() {
  return <TestsPage />;
}

import type { Metadata } from "next";
import { SubjectsPage } from "@/components/content/subjects-page";

export const metadata: Metadata = { title: "Subjects & topics" };
export default function Page() {
  return <SubjectsPage />;
}

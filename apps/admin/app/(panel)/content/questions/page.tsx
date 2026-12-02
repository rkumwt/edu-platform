import type { Metadata } from "next";
import { QuestionsPage } from "@/components/content/questions-page";

export const metadata: Metadata = { title: "Question bank" };
export default function Page() {
  return <QuestionsPage />;
}

import type { Metadata } from "next";
import { ExamPagesPage } from "@/components/content/exam-pages";

export const metadata: Metadata = { title: "Exam pages" };
export default function Page() {
  return <ExamPagesPage />;
}

import type { Metadata } from "next";
import { NoteEditorPage } from "@/components/content/notes-pages";

export const metadata: Metadata = { title: "New note" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ examId?: string }>;
}) {
  const { examId } = await searchParams;
  return <NoteEditorPage examId={examId} />;
}

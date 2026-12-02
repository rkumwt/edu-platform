import type { Metadata } from "next";
import { NoteEditorPage } from "@/components/content/notes-pages";

export const metadata: Metadata = { title: "Edit note" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <NoteEditorPage id={id} />;
}

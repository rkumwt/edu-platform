import type { Metadata } from "next";
import { NotesList } from "@/components/content/notes-pages";

export const metadata: Metadata = { title: "Notes" };
export default function Page() {
  return <NotesList />;
}

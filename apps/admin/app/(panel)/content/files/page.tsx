import type { Metadata } from "next";
import { FilesPage } from "@/components/content/files-page";

export const metadata: Metadata = { title: "PDFs" };
export default function Page() {
  return <FilesPage />;
}

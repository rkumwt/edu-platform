import type { Metadata } from "next";
import { ImportPage } from "@/components/content/import-page";

export const metadata: Metadata = { title: "Import questions" };
export default function Page() {
  return <ImportPage />;
}

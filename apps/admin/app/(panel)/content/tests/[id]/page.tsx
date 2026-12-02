import type { Metadata } from "next";
import { TestBuilder } from "@/components/content/test-builder";

export const metadata: Metadata = { title: "Test builder" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TestBuilder id={id} />;
}

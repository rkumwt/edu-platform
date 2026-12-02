import type { Metadata } from "next";
import { UserDetailView } from "@/components/users/user-detail";

export const metadata: Metadata = { title: "User" };
export default async function Page({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  return <UserDetailView publicId={decodeURIComponent(publicId)} />;
}

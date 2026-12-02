import type { Metadata } from "next";
import { RoleForm } from "@/components/roles/role-form";

export const metadata: Metadata = { title: "Edit role" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RoleForm roleId={id} />;
}

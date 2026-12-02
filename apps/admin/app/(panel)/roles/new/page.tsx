import type { Metadata } from "next";
import { RoleForm } from "@/components/roles/role-form";

export const metadata: Metadata = { title: "New role" };
export default function Page() {
  return <RoleForm />;
}

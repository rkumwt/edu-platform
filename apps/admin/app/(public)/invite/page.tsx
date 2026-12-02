import type { Metadata } from "next";
import { Suspense } from "react";
import { InviteForm } from "@/components/auth/invite-form";

export const metadata: Metadata = { title: "Accept invitation" };

export default function InvitePage() {
  return (
    <Suspense>
      <InviteForm />
    </Suspense>
  );
}

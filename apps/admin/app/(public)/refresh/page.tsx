import { Suspense } from "react";
import { RefreshSession } from "@/components/auth/refresh-session";

export default function RefreshPage() {
  return (
    <Suspense>
      <RefreshSession />
    </Suspense>
  );
}

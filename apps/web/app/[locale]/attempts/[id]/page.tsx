"use client";

import type { AttemptDto } from "@repo/types";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useEffect } from "react";
import { FormAlert } from "@/components/auth/form-alert";
import { AttemptScreen } from "@/components/tests/attempt-screen";
import { useRouter } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import { useErrorMessage } from "@/lib/use-error-message";

/** Full-screen test (no dashboard chrome). Finished attempts go to their result. */
export default function AttemptPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toMessage = useErrorMessage();
  const attempt = useQuery({
    queryKey: ["attempt", id],
    queryFn: () => api<AttemptDto>(`/attempts/${id}`),
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  });

  useEffect(() => {
    if (attempt.data?.status === "submitted") router.replace(`/results/${id}`);
  }, [attempt.data, id, router]);

  if (attempt.isError) {
    return (
      <main className="mx-auto max-w-lg p-6">
        <FormAlert message={toMessage(attempt.error)} />
      </main>
    );
  }
  if (!attempt.data || attempt.data.status !== "in_progress") return null;
  return <AttemptScreen attempt={attempt.data} />;
}

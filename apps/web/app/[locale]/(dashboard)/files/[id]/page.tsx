"use client";

import { Button } from "@repo/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { FormAlert } from "@/components/auth/form-alert";
import { api } from "@/lib/api/client";
import { useErrorMessage } from "@/lib/use-error-message";

/** PDF viewer: the browser's built-in viewer on a 10-minute signed URL. */
export default function FilePage() {
  const t = useTranslations("Notes");
  const { id } = useParams<{ id: string }>();
  const toMessage = useErrorMessage();
  const file = useQuery({
    queryKey: ["file-url", id],
    queryFn: () => api<{ title: string; url: string }>(`/content/files/${id}/url`),
    staleTime: 5 * 60_000, // refetch before the 10-minute link expires
    retry: false,
  });
  if (file.isError) return <FormAlert message={toMessage(file.error)} />;
  if (!file.data) return null;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">{file.data.title}</h1>
        <Button variant="outline" size="sm" asChild>
          <a href={file.data.url} target="_blank" rel="noopener noreferrer">
            {t("openInNewTab")}
          </a>
        </Button>
      </div>
      <iframe
        src={file.data.url}
        title={file.data.title}
        className="h-[80vh] w-full rounded-md border"
      />
    </div>
  );
}

"use client";

import { Button } from "@repo/ui/components/button";
import { toast } from "@repo/ui/components/sonner";
import { Share2 } from "lucide-react";
import { useTranslations } from "next-intl";

/** Native share sheet on phones; copies the link elsewhere. */
export function ShareButton({ title }: { title: string }) {
  const t = useTranslations("PublicProfile");
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={async () => {
        const url = window.location.href;
        if (navigator.share) {
          await navigator.share({ title, text: t("shareText"), url }).catch(() => undefined);
        } else {
          await navigator.clipboard.writeText(url);
          toast.success(t("copied"));
        }
      }}
    >
      <Share2 /> {t("share")}
    </Button>
  );
}

"use client";

import { AVATAR_MAX_BYTES, AVATAR_MIME_TYPES, type MeDto } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { toast } from "@repo/ui/components/sonner";
import { UserAvatar } from "@/components/dashboard/user-avatar";
import { useMe, useSetMe } from "@/hooks/use-me";
import { api } from "@/lib/api/client";
import { useErrorMessage } from "@/lib/use-error-message";

export function AvatarCard() {
  const t = useTranslations("Profile");
  const toMessage = useErrorMessage();
  const { data: me } = useMe();
  const setMe = useSetMe();
  const input = useRef<HTMLInputElement>(null);

  const upload = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return api<MeDto>("/me/avatar", { body: form });
    },
    onSuccess: setMe,
    onError: (err) => toast.error(toMessage(err)),
  });
  const remove = useMutation({
    mutationFn: () => api<MeDto>("/me/avatar", { method: "DELETE" }),
    onSuccess: setMe,
    onError: (err) => toast.error(toMessage(err)),
  });

  const onFile = (file: File | undefined) => {
    if (!file) return;
    // Quick client-side checks; the API re-checks and re-encodes everything.
    if (!(AVATAR_MIME_TYPES as readonly string[]).includes(file.type))
      return toast.error(toMessage("UNSUPPORTED_IMAGE"));
    if (file.size > AVATAR_MAX_BYTES) return toast.error(toMessage("PAYLOAD_TOO_LARGE"));
    upload.mutate(file);
  };

  if (!me) return null;
  const busy = upload.isPending || remove.isPending;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("photo")}</CardTitle>
        <CardDescription>{t("photoHint")}</CardDescription>
      </CardHeader>
      <CardContent className="flex items-center gap-4">
        <UserAvatar
          name={me.profile.fullName}
          url={me.profile.avatarUrl}
          className="size-20 text-xl"
        />
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept={AVATAR_MIME_TYPES.join(",")}
            className="sr-only"
            aria-label={t("upload")}
            onChange={(e) => {
              onFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            {upload.isPending ? t("uploading") : t("upload")}
          </Button>
          {me.profile.avatarUrl ? (
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => remove.mutate()}>
              {t("remove")}
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

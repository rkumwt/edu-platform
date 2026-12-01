"use client";

import type { MeDto } from "@repo/types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, Settings, User } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import { UserAvatar } from "./user-avatar";

export function UserMenu({ me }: { me: MeDto }) {
  const t = useTranslations("Nav");
  const locale = useLocale();
  const router = useRouter();
  const qc = useQueryClient();

  const logout = async () => {
    await api("/auth/logout", { method: "POST", noRefresh: true }).catch(() => undefined);
    qc.clear();
    router.replace(`/${locale}/login`);
    router.refresh();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={me.profile.fullName}
      >
        <UserAvatar name={me.profile.fullName} url={me.profile.avatarUrl} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="grid">
          <span className="truncate">{me.profile.fullName}</span>
          <span className="truncate text-xs font-normal text-muted-foreground">
            @{me.profile.username}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/profile">
            <User /> {t("profile")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings /> {t("settings")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void logout()}>
          <LogOut /> {t("logout")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

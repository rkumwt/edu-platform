"use client";

import type { MeDto } from "@repo/types";
import { Button } from "@repo/ui/components/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@repo/ui/components/sheet";
import { GraduationCap, Menu } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { PointsBadge } from "@/components/rewards/points-badge";
import { useMe } from "@/hooks/use-me";
import { Link } from "@/i18n/navigation";
import { SidebarNav } from "./sidebar-nav";
import { UserMenu } from "./user-menu";

export function DashboardShell({
  initialMe,
  children,
}: {
  initialMe: MeDto;
  children: React.ReactNode;
}) {
  const t = useTranslations();
  // Seeds the query cache so every client component below can useMe() instantly.
  const { data: me = initialMe } = useMe(initialMe);
  const [open, setOpen] = useState(false);

  const brand = (
    <Link href="/dashboard" className="flex items-center gap-2 whitespace-nowrap font-semibold">
      <GraduationCap className="size-5" />
      {t("Common.appName")}
    </Link>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-60 shrink-0 border-r bg-muted/30 p-4 md:block">
        <div className="mb-6 px-2">{brand}</div>
        <SidebarNav />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center gap-2 border-b px-4">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden"
                aria-label={t("Nav.openMenu")}
              >
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-64 p-4">
              <SheetHeader className="mb-4 p-0">
                <SheetTitle>{brand}</SheetTitle>
              </SheetHeader>
              <SidebarNav onNavigate={() => setOpen(false)} />
            </SheetContent>
          </Sheet>
          <div className="md:hidden">{brand}</div>
          <div className="ml-auto flex items-center gap-2">
            <PointsBadge />
            <LanguageSwitcher />
            <UserMenu me={me} />
          </div>
        </header>
        <main className="mx-auto w-full max-w-4xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}

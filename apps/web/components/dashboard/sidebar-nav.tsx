"use client";

import { Badge } from "@repo/ui/components/badge";
import { cn } from "@repo/ui/lib/utils";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { NAV_ITEMS } from "./nav-items";

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const t = useTranslations();
  const pathname = usePathname();

  return (
    <nav className="grid gap-1" aria-label="Main">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        // "/dashboard" has child pages of its own (orders, refer…): match it exactly.
        const active =
          pathname === item.href ||
          (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
        const cls = cn(
          "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
          active
            ? "bg-accent font-medium text-accent-foreground"
            : "text-muted-foreground hover:bg-accent/60",
        );
        if ("soon" in item && item.soon) {
          return (
            <span
              key={item.key}
              className={cn(cls, "cursor-not-allowed opacity-60")}
              aria-disabled="true"
            >
              <Icon className="size-4" />
              {t(`Nav.${item.key}`)}
              <Badge variant="secondary" className="ml-auto text-[10px]">
                {t("Common.comingSoon")}
              </Badge>
            </span>
          );
        }
        return (
          <Link
            key={item.key}
            href={item.href}
            className={cls}
            aria-current={active ? "page" : undefined}
            onClick={onNavigate}
          >
            <Icon className="size-4" />
            {t(`Nav.${item.key}`)}
          </Link>
        );
      })}
    </nav>
  );
}

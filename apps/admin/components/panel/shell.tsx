"use client";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { cn } from "@repo/ui/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAdminMe } from "@/hooks/use-admin";
import { api } from "@/lib/api";
import { visibleNav } from "./nav";

export function PanelShell({ children }: { children: React.ReactNode }) {
  const { data: me, isPending, isError } = useAdminMe();
  const pathname = usePathname();
  const router = useRouter();
  const qc = useQueryClient();

  const logout = async () => {
    await api("/admin/auth/logout", { method: "POST", noRefresh: true }).catch(() => undefined);
    qc.clear();
    router.replace("/login");
    router.refresh();
  };

  if (isPending) return <div className="p-8 text-sm text-muted-foreground">Loading…</div>;
  if (isError || !me)
    return (
      <div className="p-8 text-sm text-destructive">Couldn&apos;t load your admin account.</div>
    );

  return (
    <div className="flex min-h-screen">
      <aside className="flex w-60 shrink-0 flex-col border-r bg-muted/30 p-4">
        <div className="mb-6 flex items-center gap-2 px-2 font-semibold">
          <ShieldCheck className="size-5" /> Admin
        </div>
        <nav className="grid gap-5" aria-label="Admin">
          {visibleNav(me.permissions).map((section, i) => (
            <div key={section.title ?? i} className="grid gap-1">
              {section.title ? (
                <p className="px-3 text-xs font-medium uppercase text-muted-foreground">
                  {section.title}
                </p>
              ) : null}
              {section.items.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                const cls = cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm",
                  active ? "bg-accent font-medium" : "text-muted-foreground hover:bg-accent/60",
                );
                return item.soon ? (
                  <span
                    key={item.href}
                    className={cn(cls, "cursor-not-allowed opacity-60")}
                    aria-disabled="true"
                  >
                    <Icon className="size-4" /> {item.label}
                    <Badge variant="secondary" className="ml-auto text-[10px]">
                      soon
                    </Badge>
                  </span>
                ) : (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cls}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon className="size-4" /> {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="mt-auto grid gap-2 border-t pt-4 text-sm">
          <div className="px-2">
            <p className="truncate font-medium">{me.fullName}</p>
            <p className="truncate text-xs text-muted-foreground">{me.role.name}</p>
          </div>
          <Button variant="ghost" size="sm" className="justify-start" onClick={() => void logout()}>
            <LogOut /> Sign out
          </Button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-6">{children}</main>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions}
    </div>
  );
}

/** Rendered instead of a page the admin lacks permission for (the API refuses anyway). */
export function NoAccess() {
  return <p className="text-sm text-muted-foreground">You don&apos;t have access to this page.</p>;
}

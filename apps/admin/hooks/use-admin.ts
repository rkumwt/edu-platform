"use client";

import type { AdminMeDto, PermissionKey } from "@repo/types";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export const ADMIN_ME_KEY = ["admin-me"] as const;

export function useAdminMe() {
  return useQuery({ queryKey: ADMIN_ME_KEY, queryFn: () => api<AdminMeDto>("/admin/auth/me") });
}

/** UI-only check (hide buttons/menus); the API enforces it for real. */
export function useCan(...permissions: PermissionKey[]): boolean {
  const { data } = useAdminMe();
  return !!data && permissions.every((p) => data.permissions.includes(p));
}

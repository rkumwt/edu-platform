"use client";

import type { MeDto } from "@repo/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";

export const ME_KEY = ["me"] as const;

/**
 * The signed-in user. The dashboard layout fetches it on the server and
 * passes it as `initial`, so pages render without a loading flash.
 */
export function useMe(initial?: MeDto) {
  return useQuery({ queryKey: ME_KEY, queryFn: () => api<MeDto>("/me"), initialData: initial });
}

/** After a mutation that returns the updated MeDto, store it as-is. */
export function useSetMe() {
  const qc = useQueryClient();
  return (me: MeDto) => qc.setQueryData(ME_KEY, me);
}

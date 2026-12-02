import type { PointsSummaryDto } from "@repo/types";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";

export const POINTS_KEY = ["my-points"] as const;

export function usePoints() {
  return useQuery({
    queryKey: POINTS_KEY,
    queryFn: () => api<PointsSummaryDto>("/me/points"),
    staleTime: 60_000,
  });
}

import type { LeaderboardDto, LeaderboardPeriod, PublicProfileDto } from "@repo/types";
import { serverApiUrl } from "./api/config";

/** Public, cacheable reads for server components (no cookies, so pages stay static/ISR). null = not found. */
export async function getPublic<T>(path: string, revalidate: number): Promise<T | null> {
  const res = await fetch(`${serverApiUrl()}${path}`, {
    next: { revalidate },
    signal: AbortSignal.timeout(5000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${res.status} for ${path}`);
  return ((await res.json()) as { data: T }).data;
}

export const getLeaderboard = (slug: string, period: LeaderboardPeriod, page: number) =>
  getPublic<LeaderboardDto>(
    `/public/leaderboards/${encodeURIComponent(slug)}?period=${period}&page=${page}`,
    60,
  );

export const getPublicProfile = (username: string) =>
  getPublic<PublicProfileDto>(`/public/profiles/${encodeURIComponent(username)}`, 300);

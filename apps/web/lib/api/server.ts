import "server-only";

import type { ApiSuccess, ExamSummary, MeDto } from "@repo/types";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { serverApiUrl } from "./config";
import { ApiRequestError, networkError, toApiError } from "./errors";

/** Server-side API calls give up after this long (a slow API must not hang pages or builds). */
const SERVER_TIMEOUT_MS = 5_000;

/**
 * Server Components call the API with the visitor's cookies forwarded, so
 * the API sees the same session as the browser. Never cached across users.
 */
export async function serverApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const cookieHeader = (await cookies()).toString();
  const requestId = (await headers()).get("x-request-id");
  let res: Response;
  try {
    res = await fetch(`${serverApiUrl()}${path}`, {
      ...init,
      cache: "no-store",
      signal: init.signal ?? AbortSignal.timeout(SERVER_TIMEOUT_MS),
      headers: {
        ...(cookieHeader ? { cookie: cookieHeader } : {}),
        ...(requestId ? { "x-request-id": requestId } : {}),
        ...init.headers,
      },
    });
  } catch (err) {
    throw networkError(err);
  }
  if (!res.ok) throw await toApiError(res);
  return ((await res.json()) as ApiSuccess<T>).data;
}

/**
 * The signed-in user, or null if not signed in / session ended.
 * `cache` dedupes calls within one render (layout + page both asking).
 */
export const getMe = cache(async (): Promise<MeDto | null> => {
  try {
    return await serverApi<MeDto>("/me");
  } catch (err) {
    if (err instanceof ApiRequestError && err.status === 401) return null;
    throw err;
  }
});

/** Public data: cached by Next for 5 minutes. */
export async function getExams(): Promise<ExamSummary[]> {
  let res: Response;
  try {
    res = await fetch(`${serverApiUrl()}/exams`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(SERVER_TIMEOUT_MS),
    });
  } catch {
    throw networkError();
  }
  if (!res.ok) throw await toApiError(res);
  return ((await res.json()) as ApiSuccess<ExamSummary[]>).data;
}

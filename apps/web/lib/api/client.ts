"use client";

import type { ApiPage, ApiSuccess } from "@repo/types";
import { PUBLIC_API_URL } from "./config";
import { ApiRequestError, networkError, toApiError } from "./errors";

type Body = Record<string, unknown> | unknown[] | FormData | undefined;

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: Body;
  /** Internal: don't try a silent refresh (used by auth calls themselves). */
  noRefresh?: boolean;
  signal?: AbortSignal;
}

/** Called when the session is truly gone (refresh failed). Set by <AuthEvents/>. */
let onSessionExpired: () => void = () => {};
export function setSessionExpiredHandler(fn: () => void) {
  onSessionExpired = fn;
}

// One refresh at a time: if five requests 401 together, they share one refresh.
let refreshing: Promise<boolean> | null = null;

async function doRefresh(): Promise<boolean> {
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(`${PUBLIC_API_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });
      if (res.ok) return true;
      const err = await toApiError(res);
      // Another tab refreshed a moment ago; its new cookies are already set.
      if (err.code === "REFRESH_RACE") {
        await new Promise((r) => setTimeout(r, 250));
        return true;
      }
      if (res.status !== 429) return false;
      await new Promise((r) => setTimeout(r, 1000));
    }
    return false;
  } catch {
    return false;
  }
}

export function refreshSession(): Promise<boolean> {
  // Cleared as soon as it settles (not on a timer), so a later 401 always
  // triggers a fresh refresh instead of reusing a stale result.
  refreshing ??= doRefresh().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function send(path: string, opts: RequestOptions): Promise<Response> {
  const isForm = typeof FormData !== "undefined" && opts.body instanceof FormData;
  try {
    return await fetch(`${PUBLIC_API_URL}${path}`, {
      method: opts.method ?? (opts.body ? "POST" : "GET"),
      credentials: "include", // send/receive the httpOnly auth cookies
      headers: opts.body && !isForm ? { "content-type": "application/json" } : undefined,
      body: isForm ? (opts.body as FormData) : opts.body ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw networkError();
  }
}

/** Raw request with the silent-refresh retry. Returns the Response. */
export async function apiRequest(path: string, opts: RequestOptions = {}): Promise<Response> {
  let res = await send(path, opts);
  if (res.status === 401 && !opts.noRefresh && !path.startsWith("/auth/")) {
    if (await refreshSession()) {
      res = await send(path, opts);
    } else {
      onSessionExpired();
    }
  }
  return res;
}

/** JSON API call: returns `data` from `{ data }`, throws ApiRequestError otherwise. */
export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await apiRequest(path, opts);
  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return undefined as T;
  return ((await res.json()) as ApiSuccess<T>).data;
}

/** Paginated variant: returns `{ data, meta }`. */
export async function apiPage<T>(path: string, opts: RequestOptions = {}): Promise<ApiPage<T>> {
  const res = await apiRequest(path, opts);
  if (!res.ok) throw await toApiError(res);
  return (await res.json()) as ApiPage<T>;
}

export { ApiRequestError };

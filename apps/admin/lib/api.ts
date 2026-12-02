"use client";

import type { ApiErrorBody, ApiPage, ApiSuccess } from "@repo/types";
import { PUBLIC_API_URL } from "./config";

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

async function toError(res: Response): Promise<ApiRequestError> {
  const body = (await res.json().catch(() => null)) as Partial<ApiErrorBody> | null;
  return new ApiRequestError(
    res.status,
    body?.error?.code ?? "UNKNOWN",
    body?.error?.message ?? res.statusText,
    body?.error?.details,
  );
}

let onSessionExpired: () => void = () => {};
export const setSessionExpiredHandler = (fn: () => void) => {
  onSessionExpired = fn;
};

let refreshing: Promise<boolean> | null = null;
/** One shared refresh for all concurrent 401s (admin refresh cookie, admin audience). */
export function refreshAdminSession(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${PUBLIC_API_URL}/admin/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });
      if (res.ok) return true;
      return (await toError(res)).code === "REFRESH_RACE";
    } catch {
      return false;
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

interface Opts {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  noRefresh?: boolean;
}

async function send(path: string, opts: Opts): Promise<Response> {
  try {
    return await fetch(`${PUBLIC_API_URL}${path}`, {
      method: opts.method ?? (opts.body ? "POST" : "GET"),
      credentials: "include",
      headers: opts.body ? { "content-type": "application/json" } : undefined,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiRequestError(0, "NETWORK", "Can't reach the server");
  }
}

async function request(path: string, opts: Opts): Promise<Response> {
  let res = await send(path, opts);
  if (res.status === 401 && !opts.noRefresh && !path.startsWith("/admin/auth/login")) {
    if (await refreshAdminSession()) res = await send(path, opts);
    if (res.status === 401) onSessionExpired();
  }
  return res;
}

export async function api<T>(path: string, opts: Opts = {}): Promise<T> {
  const res = await request(path, opts);
  if (!res.ok) throw await toError(res);
  if (res.status === 204) return undefined as T;
  return ((await res.json()) as ApiSuccess<T>).data;
}

export async function apiPage<T>(path: string): Promise<ApiPage<T>> {
  const res = await request(path, {});
  if (!res.ok) throw await toError(res);
  return (await res.json()) as ApiPage<T>;
}

/** Human message for an error (admin UI is English). */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiRequestError) {
    if (err.status >= 500) return "Something went wrong. Please try again.";
    // Validation errors: name the first offending field instead of a generic line.
    const first = Array.isArray(err.details)
      ? (err.details[0] as { path?: string; message?: string } | undefined)
      : undefined;
    if (err.code === "VALIDATION_ERROR" && first?.message)
      return first.path ? `${first.path}: ${first.message}` : first.message;
    return err.message;
  }
  return "Something went wrong. Please try again.";
}

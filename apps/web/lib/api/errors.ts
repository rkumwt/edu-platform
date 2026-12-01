import type { ApiErrorBody, ApiValidationIssue } from "@repo/types";

/** Thrown by both the browser and server API clients for any non-2xx response. */
export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: ApiErrorBody["error"]["details"],
    readonly requestId?: string,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }

  /** Field errors from VALIDATION_ERROR, keyed by dotted path. */
  fieldErrors(): Record<string, string> {
    if (!Array.isArray(this.details)) return {};
    return Object.fromEntries(
      (this.details as ApiValidationIssue[]).map((d) => [d.path, d.message]),
    );
  }
}

export async function toApiError(res: Response): Promise<ApiRequestError> {
  let body: Partial<ApiErrorBody> | undefined;
  try {
    body = (await res.json()) as Partial<ApiErrorBody>;
  } catch {
    // non-JSON (proxy error page, etc.)
  }
  const e = body?.error;
  return new ApiRequestError(
    res.status,
    e?.code ?? "UNKNOWN",
    e?.message ?? res.statusText,
    e?.details,
    e?.requestId,
  );
}

/** Network failure (API down, offline) as an ApiRequestError so UIs handle one type. */
export const networkError = (cause?: unknown) =>
  Object.assign(new ApiRequestError(0, "NETWORK", "Network error"), { cause });

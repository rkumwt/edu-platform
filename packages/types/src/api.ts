import { z } from "zod";

/**
 * Every API response is one of these two shapes, so clients can branch on
 * `"error" in body` without looking at the HTTP status.
 *
 *   200 { data: T }                      single resource
 *   200 { data: T[], meta: PageMeta }    paginated list
 *   4xx/5xx { error: ApiError }
 */
export interface ApiSuccess<T> {
  data: T;
}

export interface ApiPage<T> {
  data: T[];
  meta: PageMeta;
}

/** Stable, machine-readable error codes. Frontends switch on these, not messages. */
export const API_ERROR_CODES = [
  "BAD_REQUEST",
  "VALIDATION_ERROR",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "PAYLOAD_TOO_LARGE",
  "RATE_LIMITED",
  "SERVICE_UNAVAILABLE",
  "INTERNAL_ERROR",
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number] | (string & {});

export interface ApiValidationIssue {
  /** Dotted path to the field, e.g. "profile.district". */
  path: string;
  message: string;
  code: string;
}

export interface ApiError {
  code: ApiErrorCode;
  message: string;
  statusCode: number;
  /** Field errors for VALIDATION_ERROR; free-form for others. */
  details?: ApiValidationIssue[] | Record<string, unknown>;
  /** Quote this when reporting a problem; it's in the server logs too. */
  requestId?: string;
  path: string;
  timestamp: string;
}

export interface ApiErrorBody {
  error: ApiError;
}

export const MAX_PAGE_SIZE = 100;

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

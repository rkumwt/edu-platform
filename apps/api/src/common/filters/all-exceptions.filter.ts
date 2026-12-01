import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { ThrottlerException } from "@nestjs/throttler";
import { type ApiErrorBody, type ApiErrorCode } from "@repo/types";
import { type Request, type Response } from "express";
import { Prisma } from "../../generated/prisma/client.js";
import { uniqueTarget } from "../../prisma/prisma-errors.js";

const CODE_BY_STATUS: Record<number, ApiErrorCode> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  413: "PAYLOAD_TOO_LARGE",
  429: "RATE_LIMITED",
  503: "SERVICE_UNAVAILABLE",
};

interface Normalized {
  status: number;
  code: ApiErrorCode;
  message: string;
  details?: ApiErrorBody["error"]["details"];
}

/**
 * Turns every thrown error into the `{ error: {...} }` shape from @repo/types.
 * Unknown errors become a generic 500 so internals (SQL, stack traces) never
 * reach the client; the full error is logged with the request id instead.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger("ExceptionFilter");

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== "http") throw exception;
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request & { id?: string }>();
    const res = ctx.getResponse<Response>();

    const err = normalize(exception);
    if (err.status >= 500) {
      if (exception instanceof HttpException) {
        // Thrown on purpose (e.g. 503 "not configured"): one line, no stack.
        this.logger.warn(
          { requestId: req.id, code: err.code },
          `${err.status} on ${req.method} ${req.url}: ${err.message}`,
        );
      } else {
        this.logger.error(
          { err: exception, requestId: req.id },
          `Unhandled error on ${req.method} ${req.url}`,
        );
      }
    }

    const body: ApiErrorBody = {
      error: {
        code: err.code,
        message: err.message,
        statusCode: err.status,
        ...(err.details ? { details: err.details } : {}),
        requestId: req.id ? String(req.id) : undefined,
        path: req.originalUrl ?? req.url,
        timestamp: new Date().toISOString(),
      },
    };
    if (!res.headersSent) res.status(err.status).json(body);
  }
}

export function normalize(exception: unknown): Normalized {
  if (exception instanceof ThrottlerException) {
    return { status: 429, code: "RATE_LIMITED", message: "Too many requests, please slow down" };
  }

  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const response = exception.getResponse();
    const fallbackCode =
      CODE_BY_STATUS[status] ?? (status >= 500 ? "INTERNAL_ERROR" : "BAD_REQUEST");
    if (typeof response === "string") return { status, code: fallbackCode, message: response };
    const r = response as {
      code?: string;
      message?: string | string[];
      details?: Normalized["details"];
    };
    const message = Array.isArray(r.message)
      ? r.message.join("; ")
      : (r.message ?? exception.message);
    return { status, code: r.code ?? fallbackCode, message, details: r.details };
  }

  // Map the Prisma errors that are really client errors.
  if (exception instanceof Prisma.PrismaClientKnownRequestError) {
    if (exception.code === "P2002") {
      const target = uniqueTarget(exception);
      return {
        status: 409,
        code: "CONFLICT",
        message: "A record with this value already exists",
        details: target && target !== "unknown" ? { fields: target.split(",") } : undefined,
      };
    }
    if (exception.code === "P2025") {
      return { status: 404, code: "NOT_FOUND", message: "Record not found" };
    }
  }

  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    code: "INTERNAL_ERROR",
    message: "Something went wrong. Please try again.",
  };
}

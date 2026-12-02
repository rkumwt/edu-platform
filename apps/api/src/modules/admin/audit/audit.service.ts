import { Injectable, Logger } from "@nestjs/common";
import { type Request } from "express";
import { Prisma } from "../../../generated/prisma/client.js";
import { PrismaService } from "../../../prisma/prisma.service.js";

export interface AuditEntry {
  adminUserId: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
}

/** Set on the request by a handler/service to enrich the automatic entry. */
export interface AuditContext {
  entityType?: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
  /** Replace the automatic action name (e.g. "admin.deactivate"). */
  action?: string;
}

export type RequestWithAudit = Request & { audit?: AuditContext; id?: string };

/** Attach before/after/entity to the audit entry for this request. */
export function setAudit(req: Request, ctx: AuditContext): void {
  const r = req as RequestWithAudit;
  r.audit = { ...r.audit, ...ctx };
}

const SECRET_KEYS = /pass(word)?|code|token|secret|otp/i;

/** Deep-copies JSON-ish data with credentials replaced, so logs never hold secrets. */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || value === undefined) return value ?? null;
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [
        k,
        SECRET_KEYS.test(k) ? "[redacted]" : redact(v, depth + 1),
      ]),
    );
  }
  return value;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Never throws: a failed audit write is logged loudly but doesn't undo the
   * admin action that already happened.
   */
  async record(entry: AuditEntry, req?: Request): Promise<void> {
    try {
      const ua = req?.headers["user-agent"];
      await this.prisma.auditLog.create({
        data: {
          adminUserId: entry.adminUserId,
          action: entry.action,
          entityType: entry.entityType ?? null,
          entityId: entry.entityId ?? null,
          before: toJson(entry.before),
          after: toJson(entry.after),
          ip: req?.ip ?? null,
          userAgent: typeof ua === "string" ? ua.slice(0, 400) : null,
          requestId: (req as RequestWithAudit | undefined)?.id
            ? String((req as RequestWithAudit).id)
            : null,
        },
      });
    } catch (err) {
      this.logger.error({ err, action: entry.action }, "Failed to write audit log");
    }
  }
}

function toJson(value: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull {
  const clean = redact(value);
  return clean === null || clean === undefined ? Prisma.DbNull : (clean as Prisma.InputJsonValue);
}

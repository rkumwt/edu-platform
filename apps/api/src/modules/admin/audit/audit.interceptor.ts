import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { type Observable, tap } from "rxjs";
import { type AdminPrincipal } from "../access/admin-principal.js";
import { AUDIT_ACTION, IS_ADMIN_PUBLIC } from "../access/metadata.js";
import { AuditService, type RequestWithAudit } from "./audit.service.js";

/**
 * Records every successful admin write (POST/PUT/PATCH/DELETE). Handlers can
 * name the action with @Audit() and add entity/before/after via setAudit().
 * Without that, the entry still records who, what route, the (redacted)
 * body and route params. Public admin routes (login) audit themselves.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly audit: AuditService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<RequestWithAudit & { admin?: AdminPrincipal }>();
    const targets = [context.getHandler(), context.getClass()];
    const isWrite = !["GET", "HEAD", "OPTIONS"].includes(req.method);
    if (!isWrite || this.reflector.getAllAndOverride<boolean>(IS_ADMIN_PUBLIC, targets))
      return next.handle();

    const meta = this.reflector.get<{ action: string; entityType?: string } | undefined>(
      AUDIT_ACTION,
      context.getHandler(),
    );
    return next.handle().pipe(
      tap(() => {
        const ctx = req.audit ?? {};
        const params = req.params as Record<string, string>;
        void this.audit.record(
          {
            adminUserId: req.admin?.userId ?? null,
            action: ctx.action ?? meta?.action ?? `${req.method} ${req.route?.path ?? req.path}`,
            entityType: ctx.entityType ?? meta?.entityType ?? null,
            entityId: ctx.entityId ?? params.id ?? params.userId ?? params.publicId ?? null,
            before: ctx.before,
            after: ctx.after ?? (Object.keys(req.body ?? {}).length ? req.body : undefined),
          },
          req,
        );
      }),
    );
  }
}

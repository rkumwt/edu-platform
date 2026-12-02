import { type CanActivate, type ExecutionContext, Injectable, SetMetadata } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { type Request } from "express";
import { type AuthUser } from "../auth/auth.types.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { SubscriptionService } from "./subscription.service.js";

export const PAID_RESOURCE = "paidResource";
/** Which route param holds the test id. */
export const PaidTest = (param = "testId") => SetMetadata(PAID_RESOURCE, { kind: "test", param });

/**
 * Route guard for paid tests: loads the test from the route param and asks
 * SubscriptionService whether this user may open it (free tests always
 * pass). Item-level checks for notes/files call the service directly.
 */
@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly subscriptions: SubscriptionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const meta = this.reflector.get<{ kind: "test"; param: string } | undefined>(
      PAID_RESOURCE,
      context.getHandler(),
    );
    if (!meta) return true;
    const req = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const id = (req.params as Record<string, string>)[meta.param];
    const test = id
      ? await this.prisma.test.findUnique({ where: { id }, select: { examId: true, isFree: true } })
      : null;
    if (!test) return true; // the handler answers 404
    await this.subscriptions.assertAccess(req.user?.id, test);
    return true;
  }
}

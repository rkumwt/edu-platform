import { type ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AuthGuard } from "@nestjs/passport";
import { AuthError } from "./session.service.js";
import { IS_ADMIN_ROUTE } from "../admin/access/metadata.js";
import { IS_PUBLIC } from "./decorators/public.decorator.js";

/**
 * Global guard. Public routes still run the strategy so `@OptionalUser()`
 * works, but a missing/invalid token doesn't block them.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard("jwt") {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  override async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== "http") return true;
    // Admin routes have their own guard (AdminAuthGuard) and cookies.
    if (
      this.reflector.getAllAndOverride<boolean>(IS_ADMIN_ROUTE, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      return true;
    }
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!isPublic) return (await super.canActivate(context)) as boolean;
    try {
      await super.canActivate(context);
    } catch {
      // anonymous is fine on public routes
    }
    return true;
  }

  override handleRequest<T>(err: unknown, user: T): T {
    if (err) throw err;
    if (!user) throw new AuthError("UNAUTHORIZED", "Please sign in");
    return user;
  }
}

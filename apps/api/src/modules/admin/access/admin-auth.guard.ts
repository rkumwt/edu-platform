import { type ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AuthGuard } from "@nestjs/passport";
import { AuthError } from "../../auth/session.service.js";
import { IS_ADMIN_PUBLIC } from "./metadata.js";

@Injectable()
export class AdminAuthGuard extends AuthGuard("admin-jwt") {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  override async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_ADMIN_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    return (await super.canActivate(context)) as boolean;
  }

  // Put the principal on req.admin (req.user stays the student slot).
  override getAuthenticateOptions() {
    return { session: false, property: "admin" };
  }

  override handleRequest<T>(err: unknown, admin: T): T {
    if (err) throw err;
    if (!admin) throw new AuthError("ADMIN_UNAUTHORIZED", "Please sign in to the admin panel");
    return admin;
  }
}

import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import { type Request } from "express";
import { type AuthUser } from "../auth.types.js";

/** `@CurrentUser() user: AuthUser` in a controller method behind JwtAuthGuard. */
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
  if (!req.user) throw new Error("CurrentUser used on a route without authentication");
  return req.user;
});

/** Same, but for @Public() routes that behave differently when signed in. */
export const OptionalUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser | undefined =>
    ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>().user,
);

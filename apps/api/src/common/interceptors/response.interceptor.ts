import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  StreamableFile,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { type Observable, map } from "rxjs";
import { RAW_RESPONSE } from "../decorators/raw-response.decorator.js";
import { Paginated } from "../pagination/pagination.js";

/** Wraps successful responses as `{ data }` or `{ data, meta }` (see @repo/types ApiSuccess). */
@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const raw = this.reflector.getAllAndOverride<boolean>(RAW_RESPONSE, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (raw || context.getType() !== "http") return next.handle();

    return next.handle().pipe(
      map((body: unknown) => {
        if (body instanceof StreamableFile || body === undefined) return body;
        if (body instanceof Paginated) return { data: body.items, meta: body.meta };
        return { data: body };
      }),
    );
  }
}

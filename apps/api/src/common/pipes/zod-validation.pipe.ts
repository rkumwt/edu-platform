import {
  type ArgumentMetadata,
  BadRequestException,
  Injectable,
  type PipeTransform,
} from "@nestjs/common";
import { type ApiValidationIssue } from "@repo/types";
import { type z } from "zod";

/**
 * Lets the shared Zod schemas from @repo/types act as Nest DTOs:
 *
 *   export class RegisterDto extends createZodDto(registerSchema) {}
 *   @Post() register(@Body() dto: RegisterDto) {}
 *
 * The class exists only so Nest's metadata can carry the schema to the global
 * pipe; the value you get is the parsed (coerced, defaulted) object.
 */
export interface ZodDto<S extends z.ZodType = z.ZodType> {
  new (): z.output<S>;
  readonly zodSchema: S;
}

export function createZodDto<S extends z.ZodType>(schema: S): ZodDto<S> {
  class Dto {
    static readonly zodSchema = schema;
  }
  return Dto as unknown as ZodDto<S>;
}

function isZodDto(metatype: unknown): metatype is ZodDto {
  return typeof metatype === "function" && "zodSchema" in metatype;
}

export class ValidationException extends BadRequestException {
  constructor(readonly issues: ApiValidationIssue[]) {
    super({ code: "VALIDATION_ERROR", message: "Request validation failed", details: issues });
  }
}

export function toValidationIssues(error: z.ZodError): ApiValidationIssue[] {
  return error.issues.map((i) => ({
    path: i.path.map(String).join("."),
    message: i.message,
    code: i.code,
  }));
}

/** Global pipe: validates any @Body/@Query/@Param whose type is a Zod DTO. */
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    if (!isZodDto(metadata.metatype)) return value;
    const result = metadata.metatype.zodSchema.safeParse(value);
    if (!result.success) throw new ValidationException(toValidationIssues(result.error));
    return result.data;
  }
}

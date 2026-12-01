import { paginationQuerySchema } from "@repo/types";
import { z } from "zod";
import { createZodDto, ValidationException, ZodValidationPipe } from "./zod-validation.pipe.js";

class PageDto extends createZodDto(paginationQuerySchema) {}
class SignupDto extends createZodDto(
  z.object({ email: z.email(), profile: z.object({ district: z.string().min(2) }) }),
) {}

describe("ZodValidationPipe", () => {
  const pipe = new ZodValidationPipe();

  it("parses and coerces valid input", () => {
    expect(pipe.transform({ page: "2" }, { type: "query", metatype: PageDto })).toEqual({
      page: 2,
      pageSize: 20,
    });
  });

  it("throws ValidationException with dotted field paths", () => {
    try {
      pipe.transform(
        { email: "nope", profile: { district: "" } },
        { type: "body", metatype: SignupDto },
      );
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationException);
      const paths = (err as ValidationException).issues.map((i) => i.path).sort();
      expect(paths).toEqual(["email", "profile.district"]);
    }
  });

  it("passes non-Zod params through untouched", () => {
    expect(pipe.transform("abc", { type: "param", metatype: String })).toBe("abc");
  });
});

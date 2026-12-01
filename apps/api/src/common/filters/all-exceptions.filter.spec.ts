import { ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { ThrottlerException } from "@nestjs/throttler";
import { Prisma } from "../../generated/prisma/client.js";
import { ValidationException } from "../pipes/zod-validation.pipe.js";
import { normalize } from "./all-exceptions.filter.js";

const prismaError = (code: string, meta?: Record<string, unknown>) =>
  new Prisma.PrismaClientKnownRequestError("db error", { code, clientVersion: "7", meta });

describe("normalize (error → API error)", () => {
  it("maps Nest HTTP exceptions to codes", () => {
    expect(normalize(new NotFoundException())).toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(normalize(new ForbiddenException("Nope"))).toMatchObject({
      status: 403,
      code: "FORBIDDEN",
      message: "Nope",
    });
  });

  it("keeps a custom code passed in the exception body", () => {
    const e = new ConflictException({ code: "USERNAME_TAKEN", message: "Username is taken" });
    expect(normalize(e)).toMatchObject({
      status: 409,
      code: "USERNAME_TAKEN",
      message: "Username is taken",
    });
  });

  it("returns field details for validation errors", () => {
    const e = new ValidationException([
      { path: "email", message: "Invalid email", code: "invalid_format" },
    ]);
    expect(normalize(e)).toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
      details: [{ path: "email" }],
    });
  });

  it("maps throttling to 429", () => {
    expect(normalize(new ThrottlerException())).toMatchObject({
      status: 429,
      code: "RATE_LIMITED",
    });
  });

  it("maps Prisma unique violations to 409 and not-found to 404", () => {
    expect(normalize(prismaError("P2002", { target: ["email"] }))).toMatchObject({
      status: 409,
      code: "CONFLICT",
      details: { fields: ["email"] },
    });
    expect(normalize(prismaError("P2025"))).toMatchObject({ status: 404, code: "NOT_FOUND" });
  });

  it("hides internals of unknown errors", () => {
    const out = normalize(new Error("relation users does not exist"));
    expect(out).toMatchObject({ status: 500, code: "INTERNAL_ERROR" });
    expect(out.message).not.toContain("relation");
    expect(normalize(prismaError("P1001")).status).toBe(500);
  });
});

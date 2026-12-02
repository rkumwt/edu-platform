import {
  Controller,
  Get,
  type INestApplication,
  NotFoundException,
  Post,
  Body,
  Query,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { paginationQuerySchema } from "@repo/types";
import request from "supertest";
import { z } from "zod";
import { E2E_THROTTLE_HEADER } from "../src/app.module.js";
import { Public } from "../src/modules/auth/decorators/public.decorator.js";
import { Paginated } from "../src/common/pagination/pagination.js";
import { createZodDto } from "../src/common/pipes/zod-validation.pipe.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { createTestApp } from "./create-app.js";

class PageQueryDto extends createZodDto(paginationQuerySchema) {}
class EchoDto extends createZodDto(z.object({ email: z.email(), age: z.number().int().min(18) })) {}

/** Test-only routes exercising the global pipe, interceptor and filter. */
@Public()
@Controller("__test")
class ProbeController {
  @Get("item")
  item() {
    return { hello: "world" };
  }

  @Get("list")
  list(@Query() q: PageQueryDto) {
    return new Paginated(["a", "b"], 42, q);
  }

  @Post("echo")
  echo(@Body() body: EchoDto) {
    return body;
  }

  @Get("missing")
  missing() {
    throw new NotFoundException("No such thing");
  }

  @Get("boom")
  boom() {
    throw new Error("secret internal detail");
  }

  @Get("limited")
  @Throttle({ default: { limit: 2, ttl: 60_000 } })
  limited() {
    return "ok";
  }
}

describe("Common layer (e2e)", () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp([ProbeController]);
  });

  afterAll(async () => {
    await app.close();
  });

  it("wraps responses in { data }", async () => {
    const res = await http().get("/api/v1/__test/item").expect(200);
    expect(res.body).toEqual({ data: { hello: "world" } });
  });

  it("returns { data, meta } for paginated results and coerces query params", async () => {
    const res = await http().get("/api/v1/__test/list?page=2&pageSize=10").expect(200);
    expect(res.body).toEqual({
      data: ["a", "b"],
      meta: { page: 2, pageSize: 10, total: 42, totalPages: 5 },
    });
  });

  it("validates bodies with shared Zod schemas", async () => {
    await http().post("/api/v1/__test/echo").send({ email: "a@b.co", age: 20 }).expect(201);
    const res = await http().post("/api/v1/__test/echo").send({ email: "x", age: 3 }).expect(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual([
      "age",
      "email",
    ]);
  });

  it("uses the error envelope with a request id", async () => {
    const res = await http().get("/api/v1/__test/missing").expect(404);
    expect(res.body.error).toMatchObject({
      code: "NOT_FOUND",
      message: "No such thing",
      statusCode: 404,
      path: "/api/v1/__test/missing",
    });
    expect(res.body.error.requestId).toBe(res.headers["x-request-id"]);
  });

  it("reuses a safe incoming X-Request-Id and replaces an unsafe one", async () => {
    const ok = await http().get("/api/v1/__test/item").set("x-request-id", "trace-abc-12345");
    expect(ok.headers["x-request-id"]).toBe("trace-abc-12345");
    const bad = await http().get("/api/v1/__test/item").set("x-request-id", "<script>");
    expect(bad.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("hides internal error details behind a 500", async () => {
    const res = await http().get("/api/v1/__test/boom").expect(500);
    expect(res.body.error.code).toBe("INTERNAL_ERROR");
    expect(JSON.stringify(res.body)).not.toContain("secret internal detail");
  });

  it("returns 404 in the same format for unknown routes", async () => {
    // Nest answers unmatched routes before guards run, so this is 404 even
    // without a session.
    const res = await http().get("/api/v1/does-not-exist").expect(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("rate-limits with 429 RATE_LIMITED", async () => {
    const limited = () => http().get("/api/v1/__test/limited").set(E2E_THROTTLE_HEADER, "on");
    await limited().expect(200);
    await limited().expect(200);
    const res = await limited().expect(429);
    expect(res.body.error.code).toBe("RATE_LIMITED");
  });

  it("connects to the migrated test database", async () => {
    const prisma = app.get(PrismaService);
    const rows = await prisma.$queryRaw<{ db: string }[]>`SELECT current_database() AS db`;
    expect(rows[0]?.db).toBe("edu_test");
    await expect(prisma.seedRun.count()).resolves.toBeTypeOf("number");
  });
});

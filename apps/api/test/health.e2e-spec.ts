import { type INestApplication } from "@nestjs/common";
import { healthResponseSchema } from "@repo/types";
import request from "supertest";
import { createTestApp } from "./create-app.js";

describe("Health (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("GET /api/v1/health reports database and Redis up", async () => {
    const res = await request(app.getHttpServer()).get("/api/v1/health").expect(200);
    const data = healthResponseSchema.parse(res.body.data);
    expect(data).toMatchObject({ status: "ok", checks: { database: "up", redis: "up" } });
  });
});

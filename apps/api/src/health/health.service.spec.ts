import { Test } from "@nestjs/testing";
import { healthResponseSchema } from "@repo/types";
import { HealthService } from "./health.service.js";

describe("HealthService", () => {
  it("returns a payload matching the shared schema", async () => {
    const moduleRef = await Test.createTestingModule({ providers: [HealthService] }).compile();
    const result = moduleRef.get(HealthService).check();
    expect(healthResponseSchema.parse(result).status).toBe("ok");
  });
});

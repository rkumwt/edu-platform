import { Prisma } from "../generated/prisma/client.js";
import { uniqueTarget } from "./prisma-errors.js";

const p2002 = (meta: Record<string, unknown>) =>
  new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "7", meta });

describe("uniqueTarget", () => {
  it("reads the driver-adapter index name (Prisma 7 + pg)", () => {
    const err = p2002({
      driverAdapterError: {
        cause: { constraint: { index: "user_profiles_username_key" }, table: "user_profiles" },
      },
    });
    expect(uniqueTarget(err)).toBe("username");
  });

  it("reads classic meta.target arrays", () => {
    expect(uniqueTarget(p2002({ target: ["email"] }))).toBe("email");
  });

  it("returns null for other errors", () => {
    expect(uniqueTarget(new Error("x"))).toBeNull();
    const p2025 = new Prisma.PrismaClientKnownRequestError("nf", {
      code: "P2025",
      clientVersion: "7",
    });
    expect(uniqueTarget(p2025)).toBeNull();
  });
});

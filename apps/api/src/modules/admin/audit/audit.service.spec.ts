import { redact } from "./audit.service.js";

describe("redact", () => {
  it("removes credentials at any depth and keeps the rest", () => {
    expect(
      redact({
        email: "a@b.co",
        password: "hunter2",
        nested: { newPassword: "x", currentPassword: "y", code: "123456", roleId: "r1" },
        list: [{ token: "t", name: "n" }],
        challengeToken: "c",
      }),
    ).toEqual({
      email: "a@b.co",
      password: "[redacted]",
      nested: {
        newPassword: "[redacted]",
        currentPassword: "[redacted]",
        code: "[redacted]",
        roleId: "r1",
      },
      list: [{ token: "[redacted]", name: "n" }],
      challengeToken: "[redacted]",
    });
  });

  it("serialises dates and bigints", () => {
    expect(redact({ at: new Date("2026-01-01T00:00:00Z"), step: 5n })).toEqual({
      at: "2026-01-01T00:00:00.000Z",
      step: "5",
    });
  });
});

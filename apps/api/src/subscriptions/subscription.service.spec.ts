import { SubscriptionService } from "./subscription.service.js";

describe("SubscriptionService (Phase 5 stub)", () => {
  const svc = new SubscriptionService();
  const exam = "e1";

  it("free content is open to everyone", async () => {
    await expect(
      svc.assertAccess(undefined, { examId: exam, isFree: true }),
    ).resolves.toBeUndefined();
  });

  it("paid content asks anonymous users to sign in", async () => {
    await expect(
      svc.assertAccess(undefined, { examId: exam, isFree: false }),
    ).rejects.toMatchObject({ response: { code: "LOGIN_REQUIRED" } });
  });

  it("paid content is locked for signed-in users until Phase 6", async () => {
    await expect(svc.assertAccess("u1", { examId: exam, isFree: false })).rejects.toMatchObject({
      response: { code: "SUBSCRIPTION_REQUIRED" },
    });
  });
});

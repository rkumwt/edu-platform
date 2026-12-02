import { type PrismaService } from "../../prisma/prisma.service.js";
import { SubscriptionService } from "./subscription.service.js";

function svc(found: boolean) {
  const findFirst = vi.fn().mockResolvedValue(found ? { id: "s1" } : null);
  const prisma = { subscription: { findFirst } } as unknown as PrismaService;
  return { service: new SubscriptionService(prisma), findFirst };
}

describe("SubscriptionService", () => {
  const exam = "e1";

  it("free content is open to everyone without a lookup", async () => {
    const { service, findFirst } = svc(false);
    await expect(
      service.assertAccess(undefined, { examId: exam, isFree: true }),
    ).resolves.toBeUndefined();
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("paid content asks anonymous users to sign in", async () => {
    await expect(
      svc(true).service.assertAccess(undefined, { examId: exam, isFree: false }),
    ).rejects.toMatchObject({ response: { code: "LOGIN_REQUIRED" } });
  });

  it("paid content needs an active subscription for that exam or all exams", async () => {
    const { service, findFirst } = svc(true);
    await expect(
      service.assertAccess("u1", { examId: exam, isFree: false }),
    ).resolves.toBeUndefined();
    const where = findFirst.mock.calls[0]![0].where;
    expect(where).toMatchObject({
      userId: "u1",
      status: "active",
      OR: [{ examId: exam }, { examId: null }],
    });
    expect(where.endsAt.gt).toBeInstanceOf(Date);
  });

  it("refuses without one", async () => {
    await expect(
      svc(false).service.assertAccess("u1", { examId: exam, isFree: false }),
    ).rejects.toMatchObject({ response: { code: "SUBSCRIPTION_REQUIRED" } });
  });
});

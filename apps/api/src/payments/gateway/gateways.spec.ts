import { MockGateway } from "./mock.gateway.js";
import { RazorpayGateway } from "./razorpay.gateway.js";
import { checkoutSignature, hmacHex } from "./signatures.js";

describe("RazorpayGateway", () => {
  const fetchMock = vi.fn<typeof fetch>();
  const rzp = new RazorpayGateway("rzp_test_key", "key_secret", "hook_secret", fetchMock);

  it("verifies the checkout signature (order_id|payment_id, key secret)", () => {
    const signature = checkoutSignature("key_secret", "order_ABC", "pay_123");
    expect(
      rzp.verifyPaymentSignature({ gatewayOrderId: "order_ABC", paymentId: "pay_123", signature }),
    ).toBe(true);
    expect(
      rzp.verifyPaymentSignature({ gatewayOrderId: "order_ABC", paymentId: "pay_999", signature }),
    ).toBe(false);
    expect(
      rzp.verifyPaymentSignature({
        gatewayOrderId: "order_ABC",
        paymentId: "pay_123",
        signature: "x",
      }),
    ).toBe(false);
  });

  it("verifies webhook signatures over the raw body with the webhook secret", () => {
    const raw = Buffer.from('{"event":"payment.captured"}');
    expect(rzp.verifyWebhook(raw, hmacHex("hook_secret", raw))).toBe(true);
    expect(rzp.verifyWebhook(raw, hmacHex("key_secret", raw))).toBe(false); // wrong secret
    expect(
      rzp.verifyWebhook(Buffer.from('{"event":"payment.captured" }'), hmacHex("hook_secret", raw)),
    ).toBe(false); // body changed
    expect(rzp.verifyWebhook(raw, undefined)).toBe(false);
  });

  it("parses payment and refund webhooks", () => {
    const captured = rzp.parseWebhook(
      {
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_1",
              order_id: "order_1",
              status: "captured",
              amount: 49900,
              method: "upi",
            },
          },
        },
      },
      { "x-razorpay-event-id": "evt_1" },
    );
    expect(captured).toMatchObject({
      id: "evt_1",
      type: "payment.captured",
      payment: { id: "pay_1", gatewayOrderId: "order_1", amountPaise: 49900, method: "upi" },
    });
    expect(
      rzp.parseWebhook(
        {
          event: "refund.processed",
          payload: { refund: { entity: { id: "rfnd_1", payment_id: "pay_1" } } },
        },
        {},
      ),
    ).toMatchObject({
      type: "refund.processed",
      refundId: "rfnd_1",
      paymentId: "pay_1",
    });
    expect(rzp.parseWebhook({ event: "order.notified" }, {})).toMatchObject({ type: "ignored" });
  });

  it("creates orders with basic auth and the amount in paise", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ id: "order_XYZ" }), { status: 200 }),
    );
    await expect(
      rzp.createOrder({
        amountPaise: 49900,
        currency: "INR",
        receipt: "o1",
        notes: { orderId: "o1" },
      }),
    ).resolves.toEqual({ gatewayOrderId: "order_XYZ" });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.razorpay.com/v1/orders");
    expect((init!.headers as Record<string, string>).authorization).toBe(
      `Basic ${Buffer.from("rzp_test_key:key_secret").toString("base64")}`,
    );
    expect(JSON.parse(init!.body as string)).toMatchObject({ amount: 49900, currency: "INR" });
  });

  it("turns API errors into a 503 without leaking details", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { description: "Bad key" } }), { status: 401 }),
    );
    await expect(rzp.fetchPayment("pay_1")).rejects.toMatchObject({
      response: { code: "GATEWAY_ERROR" },
    });
  });
});

describe("MockGateway", () => {
  const mock = new MockGateway("mock_secret");

  it("produces signatures the real verification accepts", async () => {
    const { gatewayOrderId } = await mock.createOrder();
    const paid = mock.pay(gatewayOrderId, 49900, "captured");
    expect(mock.verifyPaymentSignature({ gatewayOrderId, ...paid })).toBe(true);
    await expect(mock.fetchPayment(paid.paymentId)).resolves.toMatchObject({
      gatewayOrderId,
      amountPaise: 49900,
      status: "captured",
    });
  });

  it("signs webhooks", () => {
    const hook = mock.webhook({ event: "payment.failed" });
    expect(mock.verifyWebhook(hook.raw, hook.signature)).toBe(true);
  });
});

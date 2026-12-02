import { renderReceiptPdf } from "./receipt-pdf.js";

describe("renderReceiptPdf", () => {
  it("renders a PDF", async () => {
    const pdf = await renderReceiptPdf({
      businessName: "RPSC Exam Prep",
      receiptNo: "RCPT-000042",
      paidAt: new Date("2026-12-01T10:00:00Z"),
      customer: { name: "Asha Sharma", email: "a@b.co", publicId: "RPX-100042" },
      item: { name: "Programmer 6 months", durationDays: 180 },
      basePaise: 49900,
      discountPaise: 0,
      pointsDiscountPaise: 0,
      taxPaise: 0,
      amountPaise: 49900,
      payment: { id: "pay_123", method: "upi" },
      refunded: false,
    });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(1000);
  });
});

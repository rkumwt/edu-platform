import PDFDocument from "pdfkit";

export interface ReceiptData {
  businessName: string;
  receiptNo: string;
  paidAt: Date;
  customer: { name: string; email: string; publicId: string };
  item: { name: string; durationDays: number };
  basePaise: number;
  discountPaise: number;
  pointsDiscountPaise: number;
  taxPaise: number;
  amountPaise: number;
  payment: { id: string; method: string | null } | null;
  refunded: boolean;
}

// Standard PDF fonts have no ₹ glyph, so receipts use "Rs.".
const rs = (paise: number) =>
  `Rs. ${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** A one-page receipt (not a GST tax invoice: tax fields are ready for when GST applies). */
export function renderReceiptPdf(r: ReceiptData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 56,
      info: { Title: `Receipt ${r.receiptNo}`, Author: r.businessName },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(20).font("Helvetica-Bold").text(r.businessName);
    doc
      .moveDown(0.3)
      .fontSize(12)
      .font("Helvetica")
      .fillColor("#555")
      .text(r.refunded ? "Payment receipt (REFUNDED)" : "Payment receipt");
    doc.moveDown(1.5).fillColor("#000");

    const row = (label: string, value: string, bold = false) => {
      const y = doc.y;
      doc.font("Helvetica").fontSize(11).fillColor("#555").text(label, 56, y, { width: 200 });
      doc
        .font(bold ? "Helvetica-Bold" : "Helvetica")
        .fillColor("#000")
        .text(value, 260, y, { width: 280, align: "right" });
      doc.moveDown(0.6);
    };
    row("Receipt no.", r.receiptNo);
    row(
      "Date",
      r.paidAt.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      }),
    );
    row("Billed to", `${r.customer.name} (${r.customer.publicId})`);
    row("Email", r.customer.email);
    doc
      .moveDown(0.8)
      .moveTo(56, doc.y)
      .lineTo(540, doc.y)
      .strokeColor("#ddd")
      .stroke()
      .moveDown(0.8);

    row(`${r.item.name} — ${r.item.durationDays} days`, rs(r.basePaise));
    if (r.discountPaise) row("Discount", `- ${rs(r.discountPaise)}`);
    if (r.pointsDiscountPaise) row("Points redeemed", `- ${rs(r.pointsDiscountPaise)}`);
    row("Tax", rs(r.taxPaise));
    doc
      .moveDown(0.3)
      .moveTo(56, doc.y)
      .lineTo(540, doc.y)
      .strokeColor("#ddd")
      .stroke()
      .moveDown(0.6);
    row("Total paid", rs(r.amountPaise), true);
    if (r.payment)
      row(
        "Payment reference",
        `${r.payment.id}${r.payment.method ? ` (${r.payment.method})` : ""}`,
      );

    doc
      .moveDown(2)
      .fontSize(9)
      .fillColor("#777")
      .text("This is a computer-generated receipt and does not need a signature.", 56, doc.y, {
        width: 484,
      });
    doc.end();
  });
}

import { Injectable, Logger } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { formatInr } from "@repo/types";
import { MailService } from "../../mail/mail.service.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { ORDER_PAID, type OrderEvent } from "./payments.service.js";
import { ReceiptsService } from "./receipts.service.js";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Side effects of a paid order, decoupled from the payment transaction.
 * Phase 7 adds another listener here for referral rewards.
 */
@Injectable()
export class OrderPaidListener {
  private readonly logger = new Logger(OrderPaidListener.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly receipts: ReceiptsService,
    private readonly mail: MailService,
  ) {}

  @OnEvent(ORDER_PAID, { async: true, promisify: true })
  async sendReceipt({ orderId }: OrderEvent): Promise<void> {
    try {
      const order = await this.prisma.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { plan: true, user: { include: { profile: true } } },
      });
      const sub = await this.prisma.subscription.findFirst({
        where: { orderId },
        orderBy: { endsAt: "desc" },
      });
      const { filename, buffer } = await this.receipts.pdf(orderId);
      const hi = order.user.profile?.preferredLanguage === "hi";
      const until =
        sub?.endsAt.toLocaleDateString(hi ? "hi-IN" : "en-IN", {
          timeZone: "Asia/Kolkata",
          dateStyle: "long",
        }) ?? "";
      await this.mail.enqueue(
        {
          to: order.user.email,
          subject: hi ? `भुगतान सफल — ${order.receiptNo}` : `Payment received — ${order.receiptNo}`,
          html: hi
            ? `<p>नमस्ते ${esc(order.user.profile?.fullName ?? "")},</p><p><b>${esc(order.plan.nameHi)}</b> के लिए ${formatInr(order.amountPaise)} का भुगतान मिल गया। आपकी सदस्यता ${until} तक सक्रिय है।</p><p>रसीद संलग्न है।</p>`
            : `<p>Hi ${esc(order.user.profile?.fullName ?? "")},</p><p>We received ${formatInr(order.amountPaise)} for <b>${esc(order.plan.name)}</b>. Your access is active until ${until}.</p><p>Your receipt is attached.</p>`,
          attachments: [
            { filename, contentBase64: buffer.toString("base64"), contentType: "application/pdf" },
          ],
        },
        `receipt-${orderId}`, // dedupe: one receipt email per order
      );
    } catch (err) {
      // The payment is already applied; a failed email must not undo it.
      this.logger.error({ err, orderId }, "Could not send receipt email");
    }
  }
}

import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { AppConfigService } from "../../config/app-config.service.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { renderReceiptPdf } from "./receipt-pdf.js";

@Injectable()
export class ReceiptsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  /** PDF receipt for a paid (or later refunded) order. `userId` limits it to the owner. */
  async pdf(orderId: string, userId?: string): Promise<{ filename: string; buffer: Buffer }> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        plan: true,
        user: { include: { profile: true } },
        payments: { where: { status: { in: ["captured", "refunded"] } }, take: 1 },
      },
    });
    if (!order || (userId && order.userId !== userId))
      throw new NotFoundException({ code: "NOT_FOUND", message: "Order not found" });
    if (!order.receiptNo || !order.paidAt)
      throw new ConflictException({
        code: "NOT_PAID",
        message: "Receipts are available for paid orders",
      });
    const buffer = await renderReceiptPdf({
      businessName: this.config.get("BUSINESS_NAME"),
      receiptNo: order.receiptNo,
      paidAt: order.paidAt,
      customer: {
        name: order.user.profile?.fullName ?? order.user.email,
        email: order.user.email,
        publicId: order.user.publicId,
      },
      item: { name: order.plan.name, durationDays: order.plan.durationDays },
      basePaise: order.basePaise,
      discountPaise: order.discountPaise,
      pointsDiscountPaise: order.pointsDiscountPaise,
      taxPaise: order.taxPaise,
      amountPaise: order.amountPaise,
      payment: order.payments[0]
        ? { id: order.payments[0].gatewayPaymentId, method: order.payments[0].method }
        : null,
      refunded: order.status === "refunded",
    });
    return { filename: `${order.receiptNo}.pdf`, buffer };
  }
}

import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  type RawBodyRequest,
  Req,
  Res,
  StreamableFile,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { SkipThrottle, Throttle } from "@nestjs/throttler";
import {
  checkoutQuoteQuerySchema,
  createOrderSchema,
  type SubscriptionDto,
  verifyPaymentSchema,
} from "@repo/types";
import { type Request, type Response } from "express";
import { z } from "zod";
import { type AuthUser } from "../auth/auth.types.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import { Public } from "../auth/decorators/public.decorator.js";
import { RawResponse } from "../../common/decorators/raw-response.decorator.js";
import { createZodDto } from "../../common/pipes/zod-validation.pipe.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { PaymentsService } from "./payments.service.js";
import { PlansService } from "./plans.service.js";
import { ReceiptsService } from "./receipts.service.js";

class CreateOrderDto extends createZodDto(createOrderSchema) {}
class VerifyDto extends createZodDto(verifyPaymentSchema) {}
class QuoteQueryDto extends createZodDto(checkoutQuoteQuerySchema) {}
class MockCheckoutDto extends createZodDto(
  z.object({ orderId: z.uuid(), outcome: z.enum(["captured", "failed"]) }),
) {}
class PlansQueryDto extends createZodDto(z.object({ exam: z.string().max(80).optional() })) {}

@ApiTags("payments")
@Controller()
export class PaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly plans: PlansService,
    private readonly receipts: ReceiptsService,
    private readonly prisma: PrismaService,
  ) {}

  @Public()
  @Get("plans")
  listPlans(@Query() q: PlansQueryDto) {
    return this.plans.publicList(q.exam);
  }

  @Public()
  @Get("plans/:slug")
  getPlan(@Param("slug") slug: string) {
    return this.plans.publicGet(slug);
  }

  /** Creates our order + the gateway order. The price always comes from the plan in the DB. */
  @Post("orders")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  createOrder(@CurrentUser() user: AuthUser, @Body() dto: CreateOrderDto) {
    return this.payments.createOrder(user.id, dto.planId, dto.usePoints);
  }

  /** Price breakdown (discount, points) before paying. */
  @Get("checkout/quote")
  quote(@CurrentUser() user: AuthUser, @Query() q: QuoteQueryDto) {
    return this.payments.quote(user.id, q.planId, q.usePoints);
  }

  @Post("orders/:id/verify")
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  verify(
    @CurrentUser() user: AuthUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: VerifyDto,
  ) {
    return this.payments.verify(user.id, id, dto.paymentId, dto.signature);
  }

  @Get("me/orders")
  myOrders(@CurrentUser() user: AuthUser) {
    return this.payments.myOrders(user.id);
  }

  @Get("me/orders/:id")
  myOrder(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.payments.myOrder(user.id, id);
  }

  @Get("me/orders/:id/receipt.pdf")
  async receipt(
    @CurrentUser() user: AuthUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { filename, buffer } = await this.receipts.pdf(id, user.id);
    res.setHeader("Cache-Control", "private, no-store");
    return new StreamableFile(buffer, {
      type: "application/pdf",
      disposition: `attachment; filename="${filename}"`,
    });
  }

  @Get("me/subscriptions")
  async mySubscriptions(@CurrentUser() user: AuthUser): Promise<SubscriptionDto[]> {
    const subs = await this.prisma.subscription.findMany({
      where: { userId: user.id },
      include: {
        plan: { select: { id: true, name: true, nameHi: true } },
        exam: { select: { slug: true, name: true, nameHi: true } },
      },
      orderBy: { endsAt: "desc" },
    });
    const now = Date.now();
    return subs.map((s) => ({
      id: s.id,
      plan: s.plan,
      exam: s.exam,
      startsAt: s.startsAt.toISOString(),
      endsAt: s.endsAt.toISOString(),
      active: s.status === "active" && s.startsAt.getTime() <= now && s.endsAt.getTime() > now,
      source: s.source,
    }));
  }

  /**
   * Gateway webhooks. Must read the RAW body (signature is over the exact
   * bytes), so the app is created with rawBody: true. Public, unthrottled.
   */
  @Public()
  @SkipThrottle()
  @RawResponse()
  @Post("payments/webhooks/razorpay")
  @HttpCode(200)
  razorpayWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers("x-razorpay-signature") signature?: string,
  ) {
    return this.payments.handleWebhook(req.rawBody, signature, req.headers);
  }

  @Public()
  @SkipThrottle()
  @RawResponse()
  @Post("payments/webhooks/mock")
  @HttpCode(200)
  mockWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers("x-mock-signature") signature?: string,
  ) {
    return this.payments.handleWebhook(req.rawBody, signature, req.headers);
  }

  /** DEV ONLY (404 unless PAYMENT_GATEWAY=mock outside production): simulates the checkout popup. */
  @Post("payments/mock/checkout")
  @HttpCode(200)
  mockCheckout(@CurrentUser() user: AuthUser, @Body() dto: MockCheckoutDto) {
    return this.payments.mockCheckout(user.id, dto.orderId, dto.outcome);
  }
}

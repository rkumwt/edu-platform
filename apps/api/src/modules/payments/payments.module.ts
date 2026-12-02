import { Module } from "@nestjs/common";
import { AppConfigService } from "../../config/app-config.service.js";
import { RewardsModule } from "../rewards/rewards.module.js";
import { CommerceAdminController } from "./admin/commerce-admin.controller.js";
import { CommerceAdminService } from "./admin/commerce-admin.service.js";
import { MockGateway } from "./gateway/mock.gateway.js";
import { PAYMENT_GATEWAY, type PaymentGateway } from "./gateway/payment-gateway.js";
import { RazorpayGateway } from "./gateway/razorpay.gateway.js";
import { OrderPaidListener } from "./order-paid.listener.js";
import { PaymentsController } from "./payments.controller.js";
import { PaymentsService } from "./payments.service.js";
import { PlansService } from "./plans.service.js";
import { ReceiptsService } from "./receipts.service.js";

@Module({
  imports: [RewardsModule],
  controllers: [PaymentsController, CommerceAdminController],
  providers: [
    {
      provide: PAYMENT_GATEWAY,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService): PaymentGateway =>
        config.get("PAYMENT_GATEWAY") === "razorpay"
          ? new RazorpayGateway(
              config.get("RAZORPAY_KEY_ID")!,
              config.get("RAZORPAY_KEY_SECRET")!,
              config.get("RAZORPAY_WEBHOOK_SECRET")!,
            )
          : // Mock signing key derived from the JWT secret (dev/tests only).
            new MockGateway(`mock-gateway:${config.get("JWT_ACCESS_SECRET")}`),
    },
    PaymentsService,
    PlansService,
    ReceiptsService,
    CommerceAdminService,
    OrderPaidListener,
  ],
  exports: [PaymentsService, PAYMENT_GATEWAY],
})
export class PaymentsModule {}

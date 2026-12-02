import { Global, Module } from "@nestjs/common";
import { SubscriptionGuard } from "./subscription.guard.js";
import { SubscriptionService } from "./subscription.service.js";

@Global()
@Module({
  providers: [SubscriptionService, SubscriptionGuard],
  exports: [SubscriptionService, SubscriptionGuard],
})
export class SubscriptionsModule {}

import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from "@nestjs/core";
import { EventEmitterModule } from "@nestjs/event-emitter";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { type Request } from "express";
import { AdminModule } from "./modules/admin/admin.module.js";
import { AuthCoreModule } from "./modules/auth/auth-core.module.js";
import { AuthModule } from "./modules/auth/auth.module.js";
import { JwtAuthGuard } from "./modules/auth/jwt-auth.guard.js";
import { AllExceptionsFilter } from "./common/filters/all-exceptions.filter.js";
import { ResponseInterceptor } from "./common/interceptors/response.interceptor.js";
import { LoggerModule } from "./common/logger/logger.module.js";
import { ZodValidationPipe } from "./common/pipes/zod-validation.pipe.js";
import { AppConfigService } from "./config/app-config.service.js";
import { ContentModule } from "./modules/content/content.module.js";
import { CoreModule } from "./core.module.js";
import { ExamsModule } from "./modules/exams/exams.module.js";
import { HealthModule } from "./modules/health/health.module.js";
import { ContactModule } from "./modules/contact/contact.module.js";
import { LeaderboardsModule } from "./modules/leaderboards/leaderboards.module.js";
import { NotificationsModule } from "./modules/notifications/notifications.module.js";
import { QrLoginModule } from "./modules/qr-login/qr-login.module.js";
import { PaymentsModule } from "./modules/payments/payments.module.js";
import { SubscriptionsModule } from "./modules/subscriptions/subscriptions.module.js";
import { UsersModule } from "./modules/users/users.module.js";

/** e2e tests send this header in the one test that checks rate limiting. */
export const E2E_THROTTLE_HEADER = "x-e2e-throttle";
/**
 * Browser test suites (Playwright) send this to skip rate limits on the
 * local dev server; they sign up more than 5 accounts a minute. Honoured only
 * when NODE_ENV=development, never in production.
 */
export const DEV_SKIP_THROTTLE_HEADER = "x-dev-skip-throttle";

@Module({
  imports: [
    CoreModule,
    LoggerModule,
    // In-process domain events (order.paid → receipt email, Phase 7 referral rewards).
    EventEmitterModule.forRoot(),
    ThrottlerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        // In-memory counters (per process). Fine for one API container; switch
        // to Redis storage if we ever run several replicas.
        throttlers: [
          { ttl: config.get("THROTTLE_TTL_SEC") * 1000, limit: config.get("THROTTLE_LIMIT") },
        ],
        // e2e suites log in many times per minute; only NODE_ENV=test can skip.
        skipIf: (ctx) => {
          // WebSocket events (QR login) have their own per-IP limits in Redis.
          if (ctx.getType() !== "http") return true;
          const headers = ctx.switchToHttp().getRequest<Request>().headers;
          if (config.isTest) return !headers[E2E_THROTTLE_HEADER];
          return config.get("NODE_ENV") === "development" && !!headers[DEV_SKIP_THROTTLE_HEADER];
        },
      }),
    }),
    AuthCoreModule,
    AuthModule,
    UsersModule,
    ExamsModule,
    AdminModule,
    SubscriptionsModule,
    ContentModule,
    PaymentsModule,
    LeaderboardsModule,
    ContactModule,
    NotificationsModule,
    QrLoginModule,
    HealthModule,
  ],
  providers: [
    // Registered as providers (not app.useGlobal*) so they get DI and also
    // apply in e2e tests that build AppModule. Guards run in this order:
    // rate limit first, then authentication (deny by default; @Public opts out).
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}

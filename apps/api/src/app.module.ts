import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { AllExceptionsFilter } from "./common/filters/all-exceptions.filter.js";
import { ResponseInterceptor } from "./common/interceptors/response.interceptor.js";
import { LoggerModule } from "./common/logger/logger.module.js";
import { ZodValidationPipe } from "./common/pipes/zod-validation.pipe.js";
import { AppConfigService } from "./config/app-config.service.js";
import { CoreModule } from "./core.module.js";
import { HealthModule } from "./health/health.module.js";

@Module({
  imports: [
    CoreModule,
    LoggerModule,
    ThrottlerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        // In-memory counters (per process). Fine for one API container; switch
        // to Redis storage if we ever run several replicas.
        throttlers: [
          { ttl: config.get("THROTTLE_TTL_SEC") * 1000, limit: config.get("THROTTLE_LIMIT") },
        ],
      }),
    }),
    HealthModule,
  ],
  providers: [
    // Registered as providers (not app.useGlobal*) so they get DI and also
    // apply in e2e tests that build AppModule.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}

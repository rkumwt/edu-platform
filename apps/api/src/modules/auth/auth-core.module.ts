import { Global, Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { AppConfigService } from "../../config/app-config.service.js";
import { AuthCookies } from "./auth-cookies.js";
import { JwtStrategy } from "./jwt.strategy.js";
import { PasswordService } from "./password.service.js";
import { SessionService } from "./session.service.js";
import { VerificationTokenService } from "./verification-token.service.js";

/**
 * Low-level auth building blocks (no controllers). Split from AuthModule so
 * UsersModule can use sessions/passwords without a circular import.
 */
@Global()
@Module({
  imports: [
    PassportModule.register({ session: false }),
    JwtModule.registerAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        secret: config.get("JWT_ACCESS_SECRET"),
        signOptions: { expiresIn: config.get("JWT_ACCESS_TTL_SEC"), algorithm: "HS256" },
        verifyOptions: { algorithms: ["HS256"] },
      }),
    }),
  ],
  providers: [AuthCookies, JwtStrategy, PasswordService, SessionService, VerificationTokenService],
  exports: [AuthCookies, PasswordService, SessionService, VerificationTokenService, JwtModule],
})
export class AuthCoreModule {}

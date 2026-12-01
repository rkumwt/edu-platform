import { Module } from "@nestjs/common";
import { UsersModule } from "../users/users.module.js";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { GoogleCallbackGuard, GoogleStartGuard } from "./google/google-auth.guard.js";
import { GoogleStrategy } from "./google/google.strategy.js";

@Module({
  imports: [UsersModule],
  controllers: [AuthController],
  providers: [AuthService, GoogleStrategy, GoogleStartGuard, GoogleCallbackGuard],
  exports: [AuthService],
})
export class AuthModule {}

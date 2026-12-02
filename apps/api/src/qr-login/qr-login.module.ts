import { Module } from "@nestjs/common";
import { UsersModule } from "../users/users.module.js";
import { QrLoginController } from "./qr-login.controller.js";
import { QrLoginGateway } from "./qr-login.gateway.js";
import { QrLoginService } from "./qr-login.service.js";

@Module({
  imports: [UsersModule],
  controllers: [QrLoginController],
  providers: [QrLoginService, QrLoginGateway],
})
export class QrLoginModule {}

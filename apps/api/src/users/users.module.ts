import { Module } from "@nestjs/common";
import { MeController } from "./me.controller.js";
import { UserCreationService } from "./user-creation.service.js";
import { UsersService } from "./users.service.js";

@Module({
  controllers: [MeController],
  providers: [UsersService, UserCreationService],
  exports: [UsersService, UserCreationService],
})
export class UsersModule {}

import { Module } from "@nestjs/common";
import { HealthModule } from "./health/health.module.js";
import { StorageModule } from "./storage/storage.module.js";

@Module({
  imports: [HealthModule, StorageModule],
})
export class AppModule {}

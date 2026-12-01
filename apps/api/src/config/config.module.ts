import { Global, Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AppConfigService } from "./app-config.service.js";
import { validateEnv } from "./env.schema.js";

@Global()
@Module({
  imports: [
    ConfigModule.forRoot({
      // Reads apps/api/.env (cwd is apps/api for every script). Real env vars
      // win over the file, which is what Docker/production relies on.
      envFilePath: [".env"],
      cache: true,
      validate: validateEnv,
    }),
  ],
  providers: [AppConfigService],
  exports: [AppConfigService],
})
export class AppConfigModule {}

import { Module } from "@nestjs/common";
import { CoreModule } from "../core.module.js";
import { SeedService } from "../seed/seed.service.js";

/** Everything the CLI needs: infrastructure but no HTTP server. */
@Module({
  imports: [CoreModule],
  providers: [SeedService],
})
export class CliModule {}

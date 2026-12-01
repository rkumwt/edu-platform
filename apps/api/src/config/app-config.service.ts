import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { type Env } from "./env.schema.js";

/**
 * Typed wrapper around Nest's ConfigService: `config.get("API_PORT")` returns
 * a number, not `string | undefined`. Values are already validated at boot.
 */
@Injectable()
export class AppConfigService {
  constructor(private readonly config: ConfigService<Env, true>) {}

  get<K extends keyof Env>(key: K): Env[K] {
    return this.config.get(key, { infer: true });
  }

  get isProduction(): boolean {
    return this.get("NODE_ENV") === "production";
  }

  get isTest(): boolean {
    return this.get("NODE_ENV") === "test";
  }
}

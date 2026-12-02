import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { cookieSecure, type Env } from "./env.schema.js";

/**
 * Typed wrapper around Nest's ConfigService: `config.get("API_PORT")` returns
 * a number, not `string | undefined`. Values are already validated at boot.
 */
@Injectable()
export class AppConfigService {
  constructor(private readonly config: ConfigService<Env, true>) {}

  get<K extends keyof Env>(key: K): Env[K] {
    const value = this.config.get(key, { infer: true });
    // An optional key left blank is dropped by validateEnv, and Nest then falls
    // back to the raw process.env value: "" when Docker passes `KEY=` lines.
    // Blank means "not set", the same as in .env files.
    return (value === "" ? undefined : value) as Env[K];
  }

  get isProduction(): boolean {
    return this.get("NODE_ENV") === "production";
  }

  get isTest(): boolean {
    return this.get("NODE_ENV") === "test";
  }

  get cookieSecure(): boolean {
    return cookieSecure({
      COOKIE_SECURE: this.get("COOKIE_SECURE"),
      NODE_ENV: this.get("NODE_ENV"),
    });
  }

  get googleEnabled(): boolean {
    return Boolean(this.get("GOOGLE_CLIENT_ID"));
  }
}

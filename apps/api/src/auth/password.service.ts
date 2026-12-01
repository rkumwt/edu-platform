import { Injectable } from "@nestjs/common";
import argon2 from "argon2";

/**
 * argon2id with the library defaults (64 MiB, t=3, p=4) — OWASP-recommended
 * and ~50ms on a Mac mini. argon2.needsRehash lets us raise them later.
 */
@Injectable()
export class PasswordService {
  // Hash of a random string, used when the user doesn't exist so login takes
  // the same time either way (prevents email enumeration by timing).
  private readonly dummyHash = argon2.hash(`dummy-${Math.random()}`);

  hash(password: string): Promise<string> {
    return argon2.hash(password, { type: argon2.argon2id });
  }

  async verify(hash: string | null | undefined, password: string): Promise<boolean> {
    if (!hash) {
      await argon2.verify(await this.dummyHash, password).catch(() => false);
      return false;
    }
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }
}

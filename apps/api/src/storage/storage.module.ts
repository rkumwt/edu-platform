import { Global, Logger, Module } from "@nestjs/common";
import { S3Client } from "@aws-sdk/client-s3";
import { AppConfigService } from "../config/app-config.service.js";
import { type Env } from "../config/env.schema.js";
import { LocalDiskStorageAdapter } from "./adapters/local-disk.adapter.js";
import { S3StorageAdapter } from "./adapters/s3.adapter.js";
import { FilesController } from "./files.controller.js";
import { STORAGE_ADAPTER, type StorageAdapter } from "./storage.types.js";

type StorageEnv = Pick<
  Env,
  | "STORAGE_DRIVER"
  | "STORAGE_SIGNED_URL_TTL_SEC"
  | "STORAGE_LOCAL_DIR"
  | "STORAGE_PUBLIC_BASE_URL"
  | "STORAGE_SIGNING_SECRET"
  | "S3_BUCKET"
  | "S3_REGION"
  | "S3_ENDPOINT"
  | "S3_FORCE_PATH_STYLE"
  | "S3_ACCESS_KEY_ID"
  | "S3_SECRET_ACCESS_KEY"
  | "S3_PUBLIC_BASE_URL"
>;

/** Picks the driver. Env is already validated (see env.schema.ts). */
export function createStorageAdapter(env: StorageEnv): StorageAdapter {
  if (env.STORAGE_DRIVER === "s3") {
    const client = new S3Client({
      region: env.S3_REGION,
      endpoint: env.S3_ENDPOINT,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      // undefined → SDK default credential chain (recommended on AWS).
      credentials:
        env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
          ? { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY }
          : undefined,
    });
    return new S3StorageAdapter({
      bucket: env.S3_BUCKET!,
      region: env.S3_REGION,
      publicBaseUrl: env.S3_PUBLIC_BASE_URL,
      defaultTtlSec: env.STORAGE_SIGNED_URL_TTL_SEC,
      client,
    });
  }
  return new LocalDiskStorageAdapter({
    rootDir: env.STORAGE_LOCAL_DIR,
    publicBaseUrl: env.STORAGE_PUBLIC_BASE_URL,
    signingSecret: env.STORAGE_SIGNING_SECRET!,
    defaultTtlSec: env.STORAGE_SIGNED_URL_TTL_SEC,
  });
}

/**
 * Global so any feature module can inject STORAGE_ADAPTER without importing
 * this module. The driver is chosen once at startup from STORAGE_DRIVER.
 */
@Global()
@Module({
  controllers: [FilesController],
  providers: [
    {
      provide: STORAGE_ADAPTER,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService): StorageAdapter => {
        const keys = [
          "STORAGE_DRIVER",
          "STORAGE_SIGNED_URL_TTL_SEC",
          "STORAGE_LOCAL_DIR",
          "STORAGE_PUBLIC_BASE_URL",
          "STORAGE_SIGNING_SECRET",
          "S3_BUCKET",
          "S3_REGION",
          "S3_ENDPOINT",
          "S3_FORCE_PATH_STYLE",
          "S3_ACCESS_KEY_ID",
          "S3_SECRET_ACCESS_KEY",
          "S3_PUBLIC_BASE_URL",
        ] as const satisfies readonly (keyof StorageEnv)[];
        const env = Object.fromEntries(keys.map((k) => [k, config.get(k)])) as StorageEnv;
        const adapter = createStorageAdapter(env);
        new Logger("StorageModule").log(`Storage driver: ${adapter.driver}`);
        return adapter;
      },
    },
  ],
  exports: [STORAGE_ADAPTER],
})
export class StorageModule {}

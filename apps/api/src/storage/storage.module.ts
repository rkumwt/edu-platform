import { Global, Logger, Module } from "@nestjs/common";
import { S3Client } from "@aws-sdk/client-s3";
import { LocalDiskStorageAdapter } from "./adapters/local-disk.adapter.js";
import { S3StorageAdapter } from "./adapters/s3.adapter.js";
import { FilesController } from "./files.controller.js";
import { loadStorageEnv, type StorageEnv } from "./storage.config.js";
import { STORAGE_ADAPTER, type StorageAdapter } from "./storage.types.js";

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
      useFactory: (): StorageAdapter => {
        const adapter = createStorageAdapter(loadStorageEnv());
        new Logger("StorageModule").log(`Storage driver: ${adapter.driver}`);
        return adapter;
      },
    },
  ],
  exports: [STORAGE_ADAPTER],
})
export class StorageModule {}

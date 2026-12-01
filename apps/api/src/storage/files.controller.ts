import {
  Controller,
  ForbiddenException,
  Get,
  Inject,
  NotFoundException,
  Param,
  Query,
  Res,
  StreamableFile,
} from "@nestjs/common";
import { type Response } from "express";
import { LocalDiskStorageAdapter } from "./adapters/local-disk.adapter.js";
import { contentDisposition } from "./adapters/s3.adapter.js";
import {
  InvalidStorageKeyError,
  STORAGE_ADAPTER,
  type StorageAdapter,
  StorageObjectNotFoundError,
} from "./storage.types.js";

/**
 * Serves local-disk files through signed URLs — the local equivalent of an
 * S3 presigned URL. With STORAGE_DRIVER=s3 browsers go straight to S3 and
 * this route always 404s.
 */
@Controller("files")
export class FilesController {
  constructor(@Inject(STORAGE_ADAPTER) private readonly storage: StorageAdapter) {}

  // Express 5 named wildcard: matches keys with slashes, e.g. avatars/u1/a.webp
  @Get("*key")
  async download(
    @Param("key") keyParam: string | string[],
    @Query("exp") exp: string,
    @Query("sig") sig: string,
    @Query("dl") downloadAs: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    if (!(this.storage instanceof LocalDiskStorageAdapter)) throw new NotFoundException();

    const key = Array.isArray(keyParam) ? keyParam.join("/") : keyParam;
    if (
      typeof sig !== "string" ||
      !this.storage.verifySignature(key, Number(exp), sig, downloadAs)
    ) {
      throw new ForbiddenException("Invalid or expired link");
    }

    try {
      const file = await this.storage.get(key);
      res.setHeader("Cache-Control", "private, max-age=300");
      res.setHeader("X-Content-Type-Options", "nosniff");
      return new StreamableFile(file.body, {
        type: file.contentType,
        length: file.size,
        disposition: downloadAs ? contentDisposition(downloadAs) : "inline",
      });
    } catch (err) {
      if (err instanceof StorageObjectNotFoundError || err instanceof InvalidStorageKeyError) {
        throw new NotFoundException();
      }
      throw err;
    }
  }
}

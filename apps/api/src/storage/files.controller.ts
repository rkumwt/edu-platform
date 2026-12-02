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
import { SkipThrottle } from "@nestjs/throttler";
import { type Response } from "express";
import { RawResponse } from "../common/decorators/raw-response.decorator.js";
import { LocalDiskStorageAdapter } from "./adapters/local-disk.adapter.js";
import { contentDisposition } from "./adapters/s3.adapter.js";
import { Public } from "../modules/auth/decorators/public.decorator.js";
import {
  InvalidStorageKeyError,
  isPublicKey,
  STORAGE_ADAPTER,
  type StorageAdapter,
  StorageObjectNotFoundError,
} from "./storage.types.js";

/**
 * Serves local-disk files: keys under public/ without a signature (like a
 * public bucket path), everything else only through signed URLs (like an S3
 * presigned URL). With STORAGE_DRIVER=s3 browsers go straight to S3 and this
 * route always 404s. Access is governed by the URL, not by login.
 */
@Public()
@SkipThrottle()
@RawResponse()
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
    // public/ keys need no signature; any other key must carry a valid one.
    const publicFile = isPublicKey(key) && sig === undefined;
    if (
      !publicFile &&
      (typeof sig !== "string" || !this.storage.verifySignature(key, Number(exp), sig, downloadAs))
    ) {
      throw new ForbiddenException("Invalid or expired link");
    }

    try {
      const file = await this.storage.get(key);
      // Public keys are random and never overwritten in place, so cache hard.
      res.setHeader(
        "Cache-Control",
        publicFile ? "public, max-age=31536000, immutable" : "private, max-age=300",
      );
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

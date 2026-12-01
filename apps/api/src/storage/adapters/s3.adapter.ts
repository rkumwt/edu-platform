import { Readable } from "node:stream";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  NoSuchKey,
  NotFound,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  assertPublicKey,
  assertValidKey,
  DEFAULT_CONTENT_TYPE,
  type PutOptions,
  type SignedUrlOptions,
  type StorageAdapter,
  type StoredObject,
  type StoredObjectStream,
  StorageObjectNotFoundError,
} from "../storage.types.js";

export interface S3AdapterOptions {
  bucket: string;
  region: string;
  defaultTtlSec: number;
  client: S3Client;
  /**
   * Base URL for public/* objects, e.g. a CloudFront domain. Defaults to the
   * virtual-hosted bucket URL. The bucket policy must allow public GET on
   * public/* only.
   */
  publicBaseUrl?: string;
}

/**
 * AWS S3 driver. Also works with any S3-compatible server (Cloudflare R2,
 * Garage, SeaweedFS, ...) by setting S3_ENDPOINT and S3_FORCE_PATH_STYLE.
 * Objects are private; browsers get presigned GET URLs.
 */
export class S3StorageAdapter implements StorageAdapter {
  readonly driver = "s3" as const;

  constructor(private readonly options: S3AdapterOptions) {}

  async put(key: string, body: Buffer, options: PutOptions = {}): Promise<StoredObject> {
    assertValidKey(key);
    const contentType = options.contentType ?? DEFAULT_CONTENT_TYPE;
    await this.options.client.send(
      new PutObjectCommand({
        Bucket: this.options.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
    return { key, size: body.length, contentType };
  }

  async get(key: string): Promise<StoredObjectStream> {
    assertValidKey(key);
    try {
      const res = await this.options.client.send(
        new GetObjectCommand({ Bucket: this.options.bucket, Key: key }),
      );
      if (!(res.Body instanceof Readable)) throw new Error("Unexpected S3 body type");
      return {
        key,
        size: res.ContentLength ?? 0,
        contentType: res.ContentType ?? DEFAULT_CONTENT_TYPE,
        body: res.Body,
      };
    } catch (err) {
      throw this.mapNotFound(err, key);
    }
  }

  async exists(key: string): Promise<boolean> {
    assertValidKey(key);
    try {
      await this.options.client.send(
        new HeadObjectCommand({ Bucket: this.options.bucket, Key: key }),
      );
      return true;
    } catch (err) {
      if (this.mapNotFound(err, key) instanceof StorageObjectNotFoundError) return false;
      throw err;
    }
  }

  async delete(key: string): Promise<void> {
    assertValidKey(key);
    await this.options.client.send(
      new DeleteObjectCommand({ Bucket: this.options.bucket, Key: key }),
    );
  }

  async getSignedUrl(key: string, options: SignedUrlOptions = {}): Promise<string> {
    assertValidKey(key);
    const command = new GetObjectCommand({
      Bucket: this.options.bucket,
      Key: key,
      ResponseContentDisposition: options.downloadAs
        ? contentDisposition(options.downloadAs)
        : undefined,
    });
    return getSignedUrl(this.options.client, command, {
      expiresIn: options.expiresInSec ?? this.options.defaultTtlSec,
    });
  }

  getPublicUrl(key: string): string {
    assertPublicKey(key);
    const base =
      this.options.publicBaseUrl ??
      `https://${this.options.bucket}.s3.${this.options.region}.amazonaws.com`;
    return `${base.replace(/\/$/, "")}/${key.split("/").map(encodeURIComponent).join("/")}`;
  }

  private mapNotFound(err: unknown, key: string): unknown {
    const status = (err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (err instanceof NoSuchKey || err instanceof NotFound || status === 404) {
      return new StorageObjectNotFoundError(key);
    }
    return err;
  }
}

/** RFC 6266 attachment header with a UTF-8 filename (Hindi names included). */
export function contentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

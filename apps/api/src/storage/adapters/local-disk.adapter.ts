import { createHmac, timingSafeEqual } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile, rename } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import {
  assertPublicKey,
  assertValidKey,
  DEFAULT_CONTENT_TYPE,
  InvalidStorageKeyError,
  type PutOptions,
  type SignedUrlOptions,
  type StorageAdapter,
  type StoredObject,
  type StoredObjectStream,
  StorageObjectNotFoundError,
} from "../storage.types.js";

export interface LocalDiskOptions {
  rootDir: string;
  /** Base URL the API is reachable at, e.g. http://localhost:4000/api/v1 */
  publicBaseUrl: string;
  signingSecret: string;
  defaultTtlSec: number;
  now?: () => number;
}

interface Meta {
  contentType: string;
}

const META_SUFFIX = ".meta.json";

/**
 * Stores files under `rootDir`. Content type is kept in a small sidecar
 * `<file>.meta.json`, because the filesystem has no metadata of its own.
 *
 * Signed URLs mimic S3 presigned URLs: `/files/<key>?exp=<unix>&sig=<hmac>`.
 * The HMAC covers key + expiry (+ download name), so a URL can't be reused
 * for another file or after it expires. FilesController verifies and streams.
 */
export class LocalDiskStorageAdapter implements StorageAdapter {
  readonly driver = "local" as const;
  private readonly root: string;
  private readonly now: () => number;

  constructor(private readonly options: LocalDiskOptions) {
    this.root = resolve(options.rootDir);
    this.now = options.now ?? Date.now;
  }

  async put(key: string, body: Buffer, options: PutOptions = {}): Promise<StoredObject> {
    const path = this.pathFor(key);
    const contentType = options.contentType ?? DEFAULT_CONTENT_TYPE;
    await mkdir(dirname(path), { recursive: true });
    // Write to a temp file then rename, so readers never see a half-written file.
    const tmp = `${path}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tmp, body);
    await rename(tmp, path);
    await writeFile(path + META_SUFFIX, JSON.stringify({ contentType } satisfies Meta));
    return { key, size: body.length, contentType };
  }

  async get(key: string): Promise<StoredObjectStream> {
    const path = this.pathFor(key);
    const size = await this.sizeOf(path, key);
    const meta = await this.readMeta(path);
    return { key, size, contentType: meta.contentType, body: createReadStream(path) };
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.sizeOf(this.pathFor(key), key);
      return true;
    } catch (err) {
      if (err instanceof StorageObjectNotFoundError) return false;
      throw err;
    }
  }

  async delete(key: string): Promise<void> {
    const path = this.pathFor(key);
    // force: true → deleting a missing file is a no-op, same as S3.
    await rm(path, { force: true });
    await rm(path + META_SUFFIX, { force: true });
  }

  async getSignedUrl(key: string, options: SignedUrlOptions = {}): Promise<string> {
    assertValidKey(key);
    const ttl = options.expiresInSec ?? this.options.defaultTtlSec;
    const exp = Math.floor(this.now() / 1000) + ttl;
    const params = new URLSearchParams({ exp: String(exp) });
    if (options.downloadAs) params.set("dl", options.downloadAs);
    params.set("sig", this.sign(key, exp, options.downloadAs));
    return `${this.fileUrl(key)}?${params}`;
  }

  /** Served without a signature by FilesController because the key is under public/. */
  getPublicUrl(key: string): string {
    assertPublicKey(key);
    return this.fileUrl(key);
  }

  private fileUrl(key: string): string {
    const encodedKey = key.split("/").map(encodeURIComponent).join("/");
    return `${this.options.publicBaseUrl.replace(/\/$/, "")}/files/${encodedKey}`;
  }

  /** Returns true if the signature is valid and not expired. */
  verifySignature(key: string, exp: number, sig: string, downloadAs?: string): boolean {
    if (!Number.isFinite(exp) || exp < Math.floor(this.now() / 1000)) return false;
    const expected = Buffer.from(this.sign(key, exp, downloadAs));
    const given = Buffer.from(sig);
    return expected.length === given.length && timingSafeEqual(expected, given);
  }

  private sign(key: string, exp: number, downloadAs?: string): string {
    return createHmac("sha256", this.options.signingSecret)
      .update(`${key}\n${exp}\n${downloadAs ?? ""}`)
      .digest("base64url");
  }

  private pathFor(key: string): string {
    assertValidKey(key);
    if (key.endsWith(META_SUFFIX)) throw new InvalidStorageKeyError(key);
    const path = resolve(this.root, key);
    // Defence in depth on top of assertValidKey: never leave the root.
    if (!path.startsWith(this.root + sep)) throw new InvalidStorageKeyError(key);
    return path;
  }

  private async sizeOf(path: string, key: string): Promise<number> {
    try {
      const info = await stat(path);
      if (!info.isFile()) throw new StorageObjectNotFoundError(key);
      return info.size;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT")
        throw new StorageObjectNotFoundError(key);
      throw err;
    }
  }

  private async readMeta(path: string): Promise<Meta> {
    try {
      return JSON.parse(await readFile(path + META_SUFFIX, "utf8")) as Meta;
    } catch {
      return { contentType: DEFAULT_CONTENT_TYPE };
    }
  }
}

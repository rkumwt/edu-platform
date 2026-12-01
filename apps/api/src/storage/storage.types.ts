import { type Readable } from "node:stream";

/**
 * Storage adapter contract. The rest of the app depends only on this
 * interface (injected with the STORAGE_ADAPTER token), never on a concrete
 * driver, so switching local disk → AWS S3 is a config change only.
 *
 * Keys are POSIX-style relative paths such as "avatars/<userId>/<uuid>.webp".
 */
export interface StorageAdapter {
  readonly driver: StorageDriver;
  put(key: string, body: Buffer, options?: PutOptions): Promise<StoredObject>;
  get(key: string): Promise<StoredObjectStream>;
  exists(key: string): Promise<boolean>;
  delete(key: string): Promise<void>;
  /** Time-limited URL a browser can fetch directly (private files). */
  getSignedUrl(key: string, options?: SignedUrlOptions): Promise<string>;
  /**
   * Permanent, unsigned URL. Only for keys under `public/` (avatars, OG
   * images); throws for anything else so private files can't leak by mistake.
   */
  getPublicUrl(key: string): string;
}

/** Keys under this prefix are world-readable. Everything else is private. */
export const PUBLIC_PREFIX = "public/";

export function isPublicKey(key: string): boolean {
  return key.startsWith(PUBLIC_PREFIX);
}

export function assertPublicKey(key: string): void {
  assertValidKey(key);
  if (!isPublicKey(key)) throw new InvalidStorageKeyError(`${key} (not under ${PUBLIC_PREFIX})`);
}

export const STORAGE_DRIVERS = ["local", "s3"] as const;
export type StorageDriver = (typeof STORAGE_DRIVERS)[number];

export interface PutOptions {
  contentType?: string;
}

export interface SignedUrlOptions {
  /** Defaults to STORAGE_SIGNED_URL_TTL_SEC. */
  expiresInSec?: number;
  /** Ask the browser to download instead of display, with this filename. */
  downloadAs?: string;
}

export interface StoredObject {
  key: string;
  size: number;
  contentType: string;
}

export interface StoredObjectStream extends StoredObject {
  body: Readable;
}

/** DI token. Inject with `@Inject(STORAGE_ADAPTER) storage: StorageAdapter`. */
export const STORAGE_ADAPTER = Symbol("STORAGE_ADAPTER");

export class StorageObjectNotFoundError extends Error {
  constructor(key: string) {
    super(`Storage object not found: ${key}`);
    this.name = "StorageObjectNotFoundError";
  }
}

export class InvalidStorageKeyError extends Error {
  constructor(key: string) {
    super(`Invalid storage key: ${key}`);
    this.name = "InvalidStorageKeyError";
  }
}

export const DEFAULT_CONTENT_TYPE = "application/octet-stream";

/**
 * Rejects keys that could escape the storage root or behave differently
 * between drivers: absolute paths, "..", backslashes, empty segments,
 * control characters. Shared by both drivers so keys stay portable.
 */
export function assertValidKey(key: string): void {
  const segments = key.split("/");
  const invalid =
    key.length === 0 ||
    key.length > 512 ||
    key.includes("\\") ||
    // eslint-disable-next-line no-control-regex
    /[\u0000-\u001f]/.test(key) ||
    segments.some((s) => s === "" || s === "." || s === "..");
  if (invalid) throw new InvalidStorageKeyError(key);
}

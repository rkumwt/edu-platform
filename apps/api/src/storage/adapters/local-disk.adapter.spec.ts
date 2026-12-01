import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { text } from "node:stream/consumers";
import { InvalidStorageKeyError, StorageObjectNotFoundError } from "../storage.types.js";
import { LocalDiskStorageAdapter } from "./local-disk.adapter.js";

describe("LocalDiskStorageAdapter", () => {
  let root: string;
  let nowMs: number;
  let storage: LocalDiskStorageAdapter;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "storage-spec-"));
    nowMs = 1_700_000_000_000;
    storage = new LocalDiskStorageAdapter({
      rootDir: root,
      publicBaseUrl: "http://api.test/api/v1/",
      signingSecret: "x".repeat(32),
      defaultTtlSec: 60,
      now: () => nowMs,
    });
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("puts, reads back, and reports content type and size", async () => {
    const saved = await storage.put("avatars/u1/a.webp", Buffer.from("hello"), {
      contentType: "image/webp",
    });
    expect(saved).toEqual({ key: "avatars/u1/a.webp", size: 5, contentType: "image/webp" });

    const file = await storage.get("avatars/u1/a.webp");
    expect(file.contentType).toBe("image/webp");
    expect(file.size).toBe(5);
    expect(await text(file.body)).toBe("hello");
  });

  it("leaves no temp files behind after a write", async () => {
    await storage.put("a/b.txt", Buffer.from("x"));
    expect((await readdir(join(root, "a"))).sort()).toEqual(["b.txt", "b.txt.meta.json"]);
  });

  it("overwrites an existing key", async () => {
    await storage.put("k.txt", Buffer.from("one"));
    await storage.put("k.txt", Buffer.from("two!"));
    expect(await text((await storage.get("k.txt")).body)).toBe("two!");
  });

  it("exists / delete, and delete of a missing key is a no-op", async () => {
    await storage.put("doc.pdf", Buffer.from("%PDF"));
    expect(await storage.exists("doc.pdf")).toBe(true);
    await storage.delete("doc.pdf");
    expect(await storage.exists("doc.pdf")).toBe(false);
    await expect(storage.delete("doc.pdf")).resolves.toBeUndefined();
  });

  it("throws StorageObjectNotFoundError for missing keys", async () => {
    await expect(storage.get("nope.txt")).rejects.toBeInstanceOf(StorageObjectNotFoundError);
  });

  it.each(["../escape.txt", "/etc/passwd", "a//b", "a/./b", "a\\b", "", "x.meta.json", "a/\u0000"])(
    "rejects unsafe key %j",
    async (key) => {
      await expect(storage.put(key, Buffer.from("x"))).rejects.toBeInstanceOf(
        InvalidStorageKeyError,
      );
    },
  );

  describe("signed URLs", () => {
    function parse(url: string) {
      const u = new URL(url);
      return {
        path: u.pathname,
        exp: Number(u.searchParams.get("exp")),
        sig: u.searchParams.get("sig")!,
        dl: u.searchParams.get("dl") ?? undefined,
      };
    }

    it("builds a URL under the public base and verifies it", async () => {
      const url = await storage.getSignedUrl("notes/हिंदी नोट्स.pdf");
      const { path, exp, sig } = parse(url);
      expect(path).toBe(`/api/v1/files/notes/${encodeURIComponent("हिंदी नोट्स.pdf")}`);
      expect(exp).toBe(1_700_000_000 + 60);
      expect(storage.verifySignature("notes/हिंदी नोट्स.pdf", exp, sig)).toBe(true);
    });

    it("rejects a signature for a different key", async () => {
      const { exp, sig } = parse(await storage.getSignedUrl("a.pdf"));
      expect(storage.verifySignature("b.pdf", exp, sig)).toBe(false);
    });

    it("rejects a tampered expiry", async () => {
      const { exp, sig } = parse(await storage.getSignedUrl("a.pdf"));
      expect(storage.verifySignature("a.pdf", exp + 3600, sig)).toBe(false);
    });

    it("rejects an expired link", async () => {
      const { exp, sig } = parse(await storage.getSignedUrl("a.pdf", { expiresInSec: 10 }));
      nowMs += 11_000;
      expect(storage.verifySignature("a.pdf", exp, sig)).toBe(false);
    });

    it("binds the download filename into the signature", async () => {
      const { exp, sig, dl } = parse(await storage.getSignedUrl("a.pdf", { downloadAs: "r.pdf" }));
      expect(dl).toBe("r.pdf");
      expect(storage.verifySignature("a.pdf", exp, sig, "r.pdf")).toBe(true);
      expect(storage.verifySignature("a.pdf", exp, sig, "other.pdf")).toBe(false);
      expect(storage.verifySignature("a.pdf", exp, sig)).toBe(false);
    });

    it("rejects a signature made with another secret", async () => {
      const other = new LocalDiskStorageAdapter({
        rootDir: root,
        publicBaseUrl: "http://api.test/api/v1",
        signingSecret: "y".repeat(32),
        defaultTtlSec: 60,
        now: () => nowMs,
      });
      const { exp, sig } = parse(await other.getSignedUrl("a.pdf"));
      expect(storage.verifySignature("a.pdf", exp, sig)).toBe(false);
    });
  });
});

describe("LocalDiskStorageAdapter public URLs", () => {
  const storage = new LocalDiskStorageAdapter({
    rootDir: "/tmp/unused",
    publicBaseUrl: "http://api.test/api/v1",
    signingSecret: "x".repeat(32),
    defaultTtlSec: 60,
  });

  it("returns an unsigned URL for public/ keys", () => {
    expect(storage.getPublicUrl("public/avatars/u1/a.webp")).toBe(
      "http://api.test/api/v1/files/public/avatars/u1/a.webp",
    );
  });

  it("refuses private keys", () => {
    expect(() => storage.getPublicUrl("notes/secret.pdf")).toThrow(InvalidStorageKeyError);
  });
});

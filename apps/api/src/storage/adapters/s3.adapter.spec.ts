import { Readable } from "node:stream";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { StorageObjectNotFoundError } from "../storage.types.js";
import { contentDisposition, S3StorageAdapter } from "./s3.adapter.js";

function setup() {
  const client = new S3Client({
    region: "ap-south-1",
    credentials: { accessKeyId: "AKIATEST", secretAccessKey: "secret" },
  });
  const send = vi.spyOn(client, "send");
  const storage = new S3StorageAdapter({
    bucket: "edu-test",
    region: "ap-south-1",
    defaultTtlSec: 120,
    client,
  });
  return { client, send, storage };
}

describe("S3StorageAdapter", () => {
  it("puts with bucket, key and content type", async () => {
    const { send, storage } = setup();
    send.mockResolvedValueOnce({} as never);
    const saved = await storage.put("a/b.webp", Buffer.from("abc"), { contentType: "image/webp" });

    expect(saved).toEqual({ key: "a/b.webp", size: 3, contentType: "image/webp" });
    const cmd = send.mock.calls[0]![0] as PutObjectCommand;
    expect(cmd).toBeInstanceOf(PutObjectCommand);
    expect(cmd.input).toMatchObject({
      Bucket: "edu-test",
      Key: "a/b.webp",
      ContentType: "image/webp",
    });
  });

  it("maps NoSuchKey to StorageObjectNotFoundError", async () => {
    const { send, storage } = setup();
    send.mockRejectedValueOnce(new NoSuchKey({ message: "missing", $metadata: {} }) as never);
    await expect(storage.get("x")).rejects.toBeInstanceOf(StorageObjectNotFoundError);
  });

  it("returns the body stream on get", async () => {
    const { send, storage } = setup();
    send.mockResolvedValueOnce({
      Body: Readable.from(["hi"]),
      ContentLength: 2,
      ContentType: "text/plain",
    } as never);
    const file = await storage.get("x.txt");
    expect(file).toMatchObject({ key: "x.txt", size: 2, contentType: "text/plain" });
    expect(send.mock.calls[0]![0]).toBeInstanceOf(GetObjectCommand);
  });

  it("exists() is false on a 404 HEAD and true on success", async () => {
    const { send, storage } = setup();
    send.mockRejectedValueOnce(
      Object.assign(new Error("NotFound"), { $metadata: { httpStatusCode: 404 } }) as never,
    );
    expect(await storage.exists("x")).toBe(false);
    send.mockResolvedValueOnce({} as never);
    expect(await storage.exists("x")).toBe(true);
    expect(send.mock.calls[0]![0]).toBeInstanceOf(HeadObjectCommand);
  });

  it("exists() rethrows non-404 errors", async () => {
    const { send, storage } = setup();
    send.mockRejectedValueOnce(
      Object.assign(new Error("Denied"), { $metadata: { httpStatusCode: 403 } }) as never,
    );
    await expect(storage.exists("x")).rejects.toThrow("Denied");
  });

  it("deletes by key", async () => {
    const { send, storage } = setup();
    send.mockResolvedValueOnce({} as never);
    await storage.delete("x");
    expect(send.mock.calls[0]![0]).toBeInstanceOf(DeleteObjectCommand);
  });

  it("presigns a GET URL locally (no network call)", async () => {
    const { send, storage } = setup();
    const url = new URL(await storage.getSignedUrl("notes/a.pdf", { downloadAs: "Notes.pdf" }));
    expect(send).not.toHaveBeenCalled();
    expect(url.hostname).toBe("edu-test.s3.ap-south-1.amazonaws.com");
    expect(url.pathname).toBe("/notes/a.pdf");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("120");
    expect(url.searchParams.get("response-content-disposition")).toContain("Notes.pdf");
  });

  it("rejects unsafe keys before calling S3", async () => {
    const { send, storage } = setup();
    await expect(storage.put("../x", Buffer.from(""))).rejects.toThrow("Invalid storage key");
    expect(send).not.toHaveBeenCalled();
  });
});

describe("S3StorageAdapter public URLs", () => {
  it("uses the bucket URL by default and a CDN base when set", () => {
    const { client } = setup();
    const plain = new S3StorageAdapter({
      bucket: "b",
      region: "ap-south-1",
      defaultTtlSec: 1,
      client,
    });
    expect(plain.getPublicUrl("public/a b.webp")).toBe(
      "https://b.s3.ap-south-1.amazonaws.com/public/a%20b.webp",
    );
    const cdn = new S3StorageAdapter({
      bucket: "b",
      region: "ap-south-1",
      defaultTtlSec: 1,
      client,
      publicBaseUrl: "https://cdn.example.com/",
    });
    expect(cdn.getPublicUrl("public/x.webp")).toBe("https://cdn.example.com/public/x.webp");
    expect(() => cdn.getPublicUrl("private/x.pdf")).toThrow("not under public/");
  });
});

describe("contentDisposition", () => {
  it("encodes non-ASCII names per RFC 6266", () => {
    expect(contentDisposition("नोट्स.pdf")).toBe(
      `attachment; filename="_____.pdf"; filename*=UTF-8''${encodeURIComponent("नोट्स.pdf")}`,
    );
  });
});

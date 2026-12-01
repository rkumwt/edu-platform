import { rm } from "node:fs/promises";
import { type INestApplication } from "@nestjs/common";
import request from "supertest";
import { STORAGE_ADAPTER, type StorageAdapter } from "../src/storage/storage.types.js";
import { createTestApp } from "./create-app.js";

/** Signed URLs point at http://localhost:4000/api/v1/...; strip to a path for supertest. */
const toPath = (url: string) => {
  const u = new URL(url);
  return u.pathname + u.search;
};

describe("Storage – local driver (e2e)", () => {
  let app: INestApplication;
  let storage: StorageAdapter;

  beforeAll(async () => {
    app = await createTestApp();
    storage = app.get(STORAGE_ADAPTER);
  });

  afterAll(async () => {
    await app.close();
    await rm(process.env.STORAGE_LOCAL_DIR!, { recursive: true, force: true });
  });

  it("serves a file through its signed URL", async () => {
    await storage.put("e2e/hello.txt", Buffer.from("hello world"), { contentType: "text/plain" });
    const url = await storage.getSignedUrl("e2e/hello.txt");

    const res = await request(app.getHttpServer()).get(toPath(url)).expect(200);
    expect(res.text).toBe("hello world");
    expect(res.headers["content-type"]).toContain("text/plain");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("sends an attachment header when downloadAs is set", async () => {
    await storage.put("e2e/r.pdf", Buffer.from("%PDF-1.7"), { contentType: "application/pdf" });
    const url = await storage.getSignedUrl("e2e/r.pdf", { downloadAs: "Receipt 1.pdf" });
    const res = await request(app.getHttpServer()).get(toPath(url)).expect(200);
    expect(res.headers["content-disposition"]).toContain('filename="Receipt 1.pdf"');
  });

  it("rejects a tampered signature with 403 in the standard error format", async () => {
    const url = await storage.getSignedUrl("e2e/hello.txt");
    const res = await request(app.getHttpServer())
      .get(toPath(url).replace("e2e/hello.txt", "e2e/r.pdf"))
      .expect(403);
    expect(res.body.error).toMatchObject({ code: "FORBIDDEN", message: "Invalid or expired link" });
  });

  it("rejects a missing signature with 403", async () => {
    await request(app.getHttpServer()).get("/api/v1/files/e2e/hello.txt").expect(403);
  });

  it("returns 404 for a validly signed but missing file", async () => {
    const url = await storage.getSignedUrl("e2e/missing.txt");
    await request(app.getHttpServer()).get(toPath(url)).expect(404);
  });
});

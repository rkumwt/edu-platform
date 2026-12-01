import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, setSessionExpiredHandler } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const err = (status: number, code: string) =>
  json(status, { error: { code, message: code, statusCode: status } });

describe("api client", () => {
  const fetchMock = vi.fn<typeof fetch>();
  const expired = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    setSessionExpiredHandler(expired);
  });
  afterEach(() => {
    fetchMock.mockReset();
    expired.mockReset();
    vi.unstubAllGlobals();
  });

  const urls = () =>
    fetchMock.mock.calls.map(([u]) => String(u).replace("http://localhost:4000/api/v1", ""));

  it("unwraps { data } and sends cookies", async () => {
    fetchMock.mockResolvedValueOnce(json(200, { data: { id: 1 } }));
    await expect(api("/me")).resolves.toEqual({ id: 1 });
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ credentials: "include" });
  });

  it("refreshes silently on 401 and retries once", async () => {
    fetchMock
      .mockResolvedValueOnce(err(401, "UNAUTHORIZED"))
      .mockResolvedValueOnce(json(200, { data: { expiresInSec: 900 } }))
      .mockResolvedValueOnce(json(200, { data: { ok: true } }));
    await expect(api("/me")).resolves.toEqual({ ok: true });
    expect(urls()).toEqual(["/me", "/auth/refresh", "/me"]);
    expect(expired).not.toHaveBeenCalled();
  });

  it("shares one refresh between parallel 401s", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/refresh")) return json(200, { data: {} });
      const retried = fetchMock.mock.calls.filter(([u]) => String(u) === url).length > 1;
      return retried ? json(200, { data: url }) : err(401, "UNAUTHORIZED");
    });
    await Promise.all([api("/a"), api("/b"), api("/c")]);
    expect(urls().filter((u) => u === "/auth/refresh")).toHaveLength(1);
  });

  it("treats a refresh race as success (another tab already rotated)", async () => {
    fetchMock
      .mockResolvedValueOnce(err(401, "UNAUTHORIZED"))
      .mockResolvedValueOnce(err(401, "REFRESH_RACE"))
      .mockResolvedValueOnce(json(200, { data: "ok" }));
    await expect(api("/me")).resolves.toBe("ok");
  });

  it("reports an expired session when refresh fails", async () => {
    fetchMock
      .mockResolvedValueOnce(err(401, "UNAUTHORIZED"))
      .mockResolvedValueOnce(err(401, "SESSION_INVALID"));
    await expect(api("/me")).rejects.toMatchObject({ status: 401 });
    expect(expired).toHaveBeenCalledOnce();
  });

  it("never refreshes for auth endpoints themselves", async () => {
    fetchMock.mockResolvedValueOnce(err(401, "INVALID_CREDENTIALS"));
    await expect(api("/auth/login", { body: {} })).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
    });
    expect(urls()).toEqual(["/auth/login"]);
  });

  it("maps network failures to a NETWORK error", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const e = await api("/me").catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ApiRequestError);
    expect((e as ApiRequestError).code).toBe("NETWORK");
  });

  it("exposes validation field errors", async () => {
    fetchMock.mockResolvedValueOnce(
      json(400, {
        error: {
          code: "VALIDATION_ERROR",
          message: "x",
          statusCode: 400,
          details: [{ path: "email", message: "bad", code: "invalid_format" }],
        },
      }),
    );
    const e = (await api("/auth/register", { body: {} }).catch(
      (x: unknown) => x,
    )) as ApiRequestError;
    expect(e.fieldErrors()).toEqual({ email: "bad" });
  });
});

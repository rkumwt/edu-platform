import { type Request } from "express";
import { type RequestMeta } from "./auth.types.js";

/** req.ip honours TRUST_PROXY, so it's the real client IP behind Cloudflare. */
export function requestMeta(req: Request): RequestMeta {
  const ua = req.headers["user-agent"];
  return {
    ip: req.ip ?? null,
    userAgent: typeof ua === "string" ? ua.slice(0, 400) : null,
  };
}

import proxyAddr from "proxy-addr";
import { type Socket } from "socket.io";
import { type RequestMeta } from "../auth/auth.types.js";

type TrustFn = (addr: string, i: number) => boolean;
let trustFn: TrustFn = () => false;

/** Same TRUST_PROXY rule as Express (set from the adapter at boot). */
export function setSocketTrust(fn: TrustFn | undefined): void {
  trustFn = fn ?? (() => false);
}

/** Client IP + UA for a socket, honouring trusted proxies like req.ip does. */
export function socketMeta(socket: Socket): RequestMeta {
  const req = socket.request;
  let ip: string | null = null;
  try {
    ip = proxyAddr(req, trustFn);
  } catch {
    ip = socket.handshake.address || null;
  }
  const ua = req.headers["user-agent"];
  return { ip, userAgent: typeof ua === "string" ? ua.slice(0, 400) : null };
}

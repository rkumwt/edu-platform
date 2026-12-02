import { Logger } from "@nestjs/common";
import {
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import { type QrClientEvents, type QrServerEvents } from "@repo/types";
import { type Namespace, type Socket } from "socket.io";
import { socketMeta } from "./socket-meta.js";
import { QrLoginService } from "./qr-login.service.js";

type QrSocket = Socket<
  QrClientEvents,
  QrServerEvents,
  Record<string, never>,
  { qrId?: string; issued: number }
>;

/** A single page may ask for this many codes (auto-refresh every 60s ≈ 1 hour). */
const MAX_CODES_PER_SOCKET = 60;
/** Ignore "new code" requests faster than this. */
const MIN_REFRESH_MS = 5_000;

/**
 * Desktop side of QR login. Anonymous sockets: the browser isn't signed in
 * yet. Each connection gets a code immediately and a new one on "qr:new".
 * CORS is limited to CORS_ORIGINS by the adapter (see socket-io.adapter.ts).
 */
@WebSocketGateway({ namespace: "/qr-login" })
export class QrLoginGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(QrLoginGateway.name);
  private readonly lastIssued = new Map<string, number>();

  @WebSocketServer() private readonly server!: Namespace;

  constructor(private readonly qr: QrLoginService) {}

  afterInit(): void {
    this.qr.setNotifier((socketId, event, payload) => {
      this.server.to(socketId).emit(event, payload as never);
    });
  }

  async handleConnection(socket: QrSocket): Promise<void> {
    socket.data.issued = 0;
    await this.send(socket);
  }

  async handleDisconnect(socket: QrSocket): Promise<void> {
    this.lastIssued.delete(socket.id);
    if (socket.data.qrId) await this.qr.discard(socket.data.qrId);
  }

  @SubscribeMessage("qr:new")
  async renew(socket: QrSocket): Promise<void> {
    const last = this.lastIssued.get(socket.id) ?? 0;
    if (Date.now() - last < MIN_REFRESH_MS) return;
    await this.send(socket);
  }

  private async send(socket: QrSocket): Promise<void> {
    try {
      const meta = socketMeta(socket);
      if (socket.data.issued >= MAX_CODES_PER_SOCKET || !(await this.qr.allow(meta.ip))) {
        socket.emit("qr:error", { code: "RATE_LIMITED" });
        socket.disconnect(true);
        return;
      }
      const code = await this.qr.issue(socket.id, meta, socket.data.qrId);
      socket.data.qrId = code.id;
      socket.data.issued++;
      this.lastIssued.set(socket.id, Date.now());
      socket.emit("qr:code", code);
    } catch (err) {
      this.logger.error({ err }, "Could not issue QR code");
      socket.emit("qr:error", { code: "INTERNAL_ERROR" });
    }
  }
}

import { type INestApplicationContext } from "@nestjs/common";
import { IoAdapter } from "@nestjs/platform-socket.io";
import { type ServerOptions } from "socket.io";

/** Socket.IO lives under /api like everything else (one tunnel route in production). */
export const SOCKET_IO_PATH = "/api/socket.io";

/**
 * Socket.IO with the same allowed origins as the REST API. Origins aren't
 * known when decorators run, so they're applied here at boot.
 */
export class ConfiguredIoAdapter extends IoAdapter {
  constructor(
    app: INestApplicationContext,
    private readonly origins: string[],
  ) {
    super(app);
  }

  override createIOServer(port: number, options?: Partial<ServerOptions>) {
    return super.createIOServer(port, {
      ...(options as ServerOptions),
      path: SOCKET_IO_PATH,
      cors: { origin: this.origins, credentials: true },
      // Small JSON events only.
      maxHttpBufferSize: 10_000,
      serveClient: false,
    });
  }
}

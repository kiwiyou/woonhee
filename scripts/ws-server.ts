import { type IncomingMessage, type ServerResponse, createServer } from "node:http";
import { type RawData, type WebSocket, WebSocketServer } from "ws";
import { GameHub } from "../src/lib/server/gameHub";

const DEFAULT_HTTP_OK = 200;
const DEFAULT_HOST = "0.0.0.0";
const DEFAULT_PATH = "/ws";
const DEFAULT_PORT = 3001;
const EXIT_SUCCESS = 0;

const host = process.env.WOONHEE_WS_HOST ?? DEFAULT_HOST;
const path = process.env.WOONHEE_WS_PATH ?? DEFAULT_PATH;
const port = Number(process.env.WOONHEE_WS_PORT ?? DEFAULT_PORT);

const hub = new GameHub();

const writeHealthResponse = (_req: IncomingMessage, res: ServerResponse): void => {
  res.writeHead(DEFAULT_HTTP_OK, { "content-type": "application/json; charset=utf-8" });
  res.end(
    JSON.stringify({
      name: "woonhee-ws",
      status: "ok",
    }),
  );
};

const server = createServer(writeHealthResponse);
const wss = new WebSocketServer({
  path,
  server,
});

const handleSocketMessage = (socket: WebSocket, raw: RawData): void => {
  hub.handleMessage(socket, raw);
};

const handleSocketClose = (socket: WebSocket): void => {
  hub.handleClose(socket);
};

const attachSocketListeners = (socket: WebSocket): void => {
  socket.on("close", handleSocketClose.bind(null, socket));
  socket.on("error", handleSocketClose.bind(null, socket));
  socket.on("message", handleSocketMessage.bind(null, socket));
};

const handleConnection = (socket: WebSocket): void => {
  hub.handleConnection(socket);
  attachSocketListeners(socket);
};

const logServerReady = (): void => {
  process.stdout.write(`[woonhee/ws] listening on ws://${host}:${port}${path}\n`);
};

const onServerClosed = (): void => {
  process.exit(EXIT_SUCCESS);
};

const shutdown = (): void => {
  hub.shutdown();
  wss.close();
  server.close(onServerClosed);
};

wss.on("connection", handleConnection);
server.listen(port, host, logServerReady);
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

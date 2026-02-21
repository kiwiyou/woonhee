import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { GameHub } from "../src/lib/server/gameHub";

const host = process.env.WOONHEE_WS_HOST ?? "0.0.0.0";
const port = Number(process.env.WOONHEE_WS_PORT ?? 3001);
const path = process.env.WOONHEE_WS_PATH ?? "/ws";

const hub = new GameHub();

const server = createServer((_req, res) => {
  res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
  res.end(
    JSON.stringify({
      name: "woonhee-ws",
      status: "ok",
    }),
  );
});

const wss = new WebSocketServer({
  server,
  path,
});

wss.on("connection", (socket) => {
  hub.handleConnection(socket);

  socket.on("message", (raw) => {
    hub.handleMessage(socket, raw);
  });

  socket.on("close", () => {
    hub.handleClose(socket);
  });

  socket.on("error", () => {
    hub.handleClose(socket);
  });
});

server.listen(port, host, () => {
  console.log(`[woonhee/ws] listening on ws://${host}:${port}${path}`);
});

const shutdown = () => {
  hub.shutdown();
  wss.close();
  server.close(() => {
    process.exit(0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

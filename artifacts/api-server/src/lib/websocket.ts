import { WebSocketServer, WebSocket } from "ws";
import type { IncomingMessage } from "http";
import { logger } from "./logger";

interface WSClient {
  ws: WebSocket;
  sessionId: string;
  role: "master" | "player";
  characterId?: string;
}

const clients = new Map<WebSocket, WSClient>();

export function setupWebSocket(server: import("http").Server): WebSocketServer {
  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
    logger.info({ url: req.url }, "WebSocket connected");

    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        handleMessage(ws, msg);
      } catch {
        ws.send(JSON.stringify({ type: "error", message: "Mensagem inválida" }));
      }
    });

    ws.on("close", () => {
      const client = clients.get(ws);
      if (client) {
        logger.info({ sessionId: client.sessionId }, "WebSocket disconnected");
        clients.delete(ws);
      }
    });

    ws.on("error", (err) => {
      logger.error({ err }, "WebSocket error");
    });
  });

  return wss;
}

function handleMessage(ws: WebSocket, msg: Record<string, unknown>) {
  const type = msg.type as string;

  switch (type) {
    case "join": {
      const sessionId = String(msg.sessionId);
      const role = (msg.role === "master" ? "master" : "player") as "master" | "player";
      const characterId = msg.characterId ? String(msg.characterId) : undefined;
      clients.set(ws, { ws, sessionId, role, characterId });
      ws.send(JSON.stringify({ type: "joined", sessionId }));
      break;
    }

    case "character-updated":
    case "npc-updated":
    case "map-updated":
    case "dice-rolled":
    case "hp-updated": {
      const client = clients.get(ws);
      if (!client) break;
      broadcast(client.sessionId, msg, ws);
      break;
    }

    case "ping":
      ws.send(JSON.stringify({ type: "pong" }));
      break;

    default:
      ws.send(JSON.stringify({ type: "error", message: `Tipo desconhecido: ${type}` }));
  }
}

export function broadcast(sessionId: string, msg: Record<string, unknown>, exclude?: WebSocket) {
  const payload = JSON.stringify(msg);
  clients.forEach((client, ws) => {
    if (client.sessionId === sessionId && ws !== exclude && ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  });
}

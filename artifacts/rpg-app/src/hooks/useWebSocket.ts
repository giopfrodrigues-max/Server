import { useEffect, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getListCharactersQueryKey,
  getListNpcsQueryKey,
  getGetMapQueryKey,
} from "@workspace/api-client-react";

interface DiceRollEvent {
  type: "dice-rolled";
  roller: string;
  dice: string;
  results: number[];
  total: number;
  sessionId: number;
}

type WSMessage = Record<string, unknown>;

interface UseWebSocketOptions {
  sessionId: number;
  role: "master" | "player";
  token: string;
  characterId?: number;
  onDiceRolled?: (event: DiceRollEvent) => void;
}

export function useWebSocket({
  sessionId,
  role,
  token,
  characterId,
  onDiceRolled,
}: UseWebSocketOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const qc = useQueryClient();
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const send = useCallback((msg: WSMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);

  const connect = useCallback(() => {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "join", sessionId, role, characterId }));
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data) as WSMessage;
        switch (msg.type) {
          case "character-updated":
            qc.invalidateQueries({ queryKey: getListCharactersQueryKey(sessionId, { token }) });
            break;
          case "npc-updated":
            qc.invalidateQueries({ queryKey: getListNpcsQueryKey(sessionId, { token }) });
            break;
          case "map-updated":
            qc.invalidateQueries({ queryKey: getGetMapQueryKey(sessionId, { token }) });
            break;
          case "hp-updated":
            qc.invalidateQueries({ queryKey: getListNpcsQueryKey(sessionId, { token }) });
            break;
          case "dice-rolled":
            onDiceRolled?.(msg as unknown as DiceRollEvent);
            break;
        }
      } catch {
        // ignore
      }
    };

    ws.onclose = () => {
      reconnectRef.current = setTimeout(connect, 3000);
    };

    ws.onerror = () => {
      ws.close();
    };
  }, [sessionId, role, token, characterId, qc, onDiceRolled]);

  useEffect(() => {
    connect();
    return () => {
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
      wsRef.current?.close();
    };
  }, [connect]);

  return { send };
}

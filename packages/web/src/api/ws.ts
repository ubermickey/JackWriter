import { useEffect, useRef, useCallback, useState } from "react";

// ── Server message types ────────────────────────────────────────

interface WelcomeMsg {
  type: "welcome";
  client_id: string;
}

interface DocUpdatedMsg {
  type: "doc_updated";
  doc_id: string;
  content: string;
  by: string;
}

interface CursorMovedMsg {
  type: "cursor_moved";
  doc_id: string;
  line: number;
  col: number;
  by: string;
}

interface ErrorMsg {
  type: "error";
  message: string;
}

type ServerMsg = WelcomeMsg | DocUpdatedMsg | CursorMovedMsg | ErrorMsg;

// ── Hook interface ──────────────────────────────────────────────

interface UseWebSocketOptions {
  docId: string | null;
  onRemoteUpdate: (content: string, by: string) => void;
  onRemoteCursor?: (line: number, col: number, by: string) => void;
}

interface UseWebSocketResult {
  sendUpdate: (content: string) => void;
  sendCursor: (line: number, col: number) => void;
  clientId: string | null;
  wsConnected: boolean;
  peerCount: number;
}

export function useJackWebSocket({
  docId,
  onRemoteUpdate,
  onRemoteCursor,
}: UseWebSocketOptions): UseWebSocketResult {
  const wsRef = useRef<WebSocket | null>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [peerCount, setPeerCount] = useState(0);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const docIdRef = useRef(docId);
  docIdRef.current = docId;

  // Stable refs for callbacks to avoid re-triggering the effect
  const onRemoteUpdateRef = useRef(onRemoteUpdate);
  onRemoteUpdateRef.current = onRemoteUpdate;
  const onRemoteCursorRef = useRef(onRemoteCursor);
  onRemoteCursorRef.current = onRemoteCursor;

  useEffect(() => {
    if (!docId) return;

    let cancelled = false;

    function connect() {
      if (cancelled) return;

      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        // Subscribe to the document
        ws.send(JSON.stringify({ type: "subscribe", doc_id: docIdRef.current }));
      };

      ws.onmessage = (event) => {
        const msg: ServerMsg = JSON.parse(event.data);
        switch (msg.type) {
          case "welcome":
            setClientId(msg.client_id);
            break;
          case "doc_updated":
            onRemoteUpdateRef.current(msg.content, msg.by);
            break;
          case "cursor_moved":
            onRemoteCursorRef.current?.(msg.line, msg.col, msg.by);
            break;
          case "error":
            console.warn("[ws] server error:", msg.message);
            break;
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        wsRef.current = null;
        // Auto-reconnect after 2s
        if (!cancelled) {
          reconnectTimer.current = setTimeout(connect, 2000);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [docId]);

  const sendUpdate = useCallback(
    (content: string) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN || !docIdRef.current) return;
      ws.send(
        JSON.stringify({
          type: "update",
          doc_id: docIdRef.current,
          content,
        }),
      );
    },
    [],
  );

  const sendCursor = useCallback(
    (line: number, col: number) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN || !docIdRef.current) return;
      ws.send(
        JSON.stringify({
          type: "cursor",
          doc_id: docIdRef.current,
          line,
          col,
        }),
      );
    },
    [],
  );

  return { sendUpdate, sendCursor, clientId, wsConnected, peerCount };
}

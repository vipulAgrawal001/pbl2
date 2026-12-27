import type { WebSocket, WebSocketServer } from 'ws';

interface TrackedSocket {
  ws: WebSocket;
  rooms: Set<string>;
}

const clients = new Set<TrackedSocket>();

export function attachDispatchWebSocket(wss: WebSocketServer): void {
  wss.on('connection', (ws) => {
    const tracked: TrackedSocket = { ws, rooms: new Set() };
    clients.add(tracked);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as { type?: string; room?: string };
        if (msg.type === 'subscribe' && typeof msg.room === 'string' && msg.room.length <= 120) {
          tracked.rooms.add(msg.room);
          ws.send(JSON.stringify({ type: 'subscribed', room: msg.room }));
        } else if (msg.type === 'unsubscribe' && typeof msg.room === 'string') {
          tracked.rooms.delete(msg.room);
        } else if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
      } catch {
        // Ignore malformed websocket frames
      }
    });

    ws.on('close', () => {
      clients.delete(tracked);
    });

    ws.on('error', () => {
      clients.delete(tracked);
    });
  });
}

export function broadcastToRoom(room: string, event: string, payload: unknown): void {
  const serialized = JSON.stringify({ event, room, payload, sentAt: new Date().toISOString() });
  for (const client of clients) {
    if (client.rooms.has(room) && client.ws.readyState === 1) {
      try {
        client.ws.send(serialized);
      } catch {
        // Ignore stale client socket
      }
    }
  }
}

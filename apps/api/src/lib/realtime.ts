const channelSockets = new Map<string, Set<WebSocket>>();
const wsTokens = new Map<string, { userId: string; expiresAt: number }>();

const WS_TOKEN_TTL_MS = 1000 * 60 * 60 * 6;

export function subscribeToChannel(channelId: string, socket: WebSocket) {
  const sockets = channelSockets.get(channelId) ?? new Set<WebSocket>();
  sockets.add(socket);
  channelSockets.set(channelId, sockets);
}

export function unsubscribeFromChannel(channelId: string, socket: WebSocket) {
  const sockets = channelSockets.get(channelId);

  if (!sockets) {
    return;
  }

  sockets.delete(socket);

  if (sockets.size === 0) {
    channelSockets.delete(channelId);
  }
}

export function broadcastToChannel(channelId: string, payload: unknown) {
  const sockets = channelSockets.get(channelId);

  if (!sockets) {
    return;
  }

  const message = JSON.stringify(payload);

  for (const socket of sockets) {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(message);
    }
  }
}

export function createWebSocketToken(userId: string) {
  const token = crypto.randomUUID();
  wsTokens.set(token, { userId, expiresAt: Date.now() + WS_TOKEN_TTL_MS });
  return token;
}

export function consumeWebSocketToken(token: string) {
  const record = wsTokens.get(token);

  if (!record) {
    return null;
  }

  if (record.expiresAt < Date.now()) {
    wsTokens.delete(token);
    return null;
  }

  return record.userId;
}

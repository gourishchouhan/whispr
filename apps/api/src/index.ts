import { Hono } from "hono";
import { cors } from "hono/cors";
import {
  checkDatabaseConnection,
  getDatabaseSummary,
  getDatabasePackageName,
} from "@whispr/db";
import { auth } from "./routes/auth";
import { serverRoutes } from "./routes/servers";
import { socialRoutes } from "./routes/social";
import { consumeWebSocketToken, subscribeToChannel, unsubscribeFromChannel } from "./lib/realtime";
import { db } from "./lib/db";
import { channels, directConversations, serverMembers } from "@whispr/db";
import { and, eq, or } from "drizzle-orm";
import { findActiveSessionUser, getSessionTokenFromCookie } from "./lib/auth";
import { upgradeWebSocket, websocket } from "hono/bun";
import type { WSContext } from "hono/ws";

const app = new Hono();
const frontendOrigin = process.env.FRONTEND_ORIGIN ?? "http://localhost:3000";

app.use("*", async (c, next) => {
  if (c.req.path === "/ws") {
    return next();
  }

  return cors({
    origin: frontendOrigin,
    credentials: true,
  })(c, next);
});

app.route("/auth", auth);
app.route("/servers", serverRoutes);

app.get("/health", async (c) => {
  const databaseConnected = await checkDatabaseConnection();

  return c.json({
    ok: true,
    service: "api",
    databasePackage: getDatabasePackageName(),
    databaseConnected,
  });
});

app.get("/", (c) => {
  return c.json({
    message: "Whispr backend is running.",
    nextStep: "Build server, channel, and messaging routes on top of the auth layer.",
  });
});

app.get("/setup/summary", async (c) => {
  return c.json(await getDatabaseSummary());
});

app.route("/", socialRoutes);

app.get(
  "/ws",
  upgradeWebSocket((c) => {
    const channelId = c.req.query("channelId");
    const conversationId = c.req.query("conversationId");
    const serverId = c.req.query("serverId");
    const wsToken = c.req.query("wsToken");
    const subscriptionId = conversationId ?? channelId;

    return {
      onOpen: (_evt: Event, ws: WSContext) => {
        void (async () => {
          let userId: string | null = null;

          if (wsToken) {
            userId = consumeWebSocketToken(wsToken);
          }

          if (!userId) {
            const sessionToken = getSessionTokenFromCookie(c);
            const sessionData = sessionToken ? await findActiveSessionUser(sessionToken) : null;
            userId = sessionData?.user.id ?? null;
          }

          if (!userId) {
            ws.close(1008, "Unauthorized");
            return;
          }

          if (conversationId) {
            const conversation = await db.query.directConversations.findFirst({
              where: and(
                eq(directConversations.id, conversationId),
                or(
                  eq(directConversations.userOneId, userId),
                  eq(directConversations.userTwoId, userId),
                ),
              ),
              columns: { id: true },
            });

            if (!conversation) {
              ws.close(1008, "Conversation not found");
              return;
            }

            subscribeToChannel(conversationId, ws.raw as WebSocket);
            return;
          }

          if (!channelId || !serverId) {
            ws.close(1008, "Missing channel/server parameters");
            return;
          }

          const membership = await db
            .select({
              userId: serverMembers.userId,
            })
            .from(serverMembers)
            .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, userId)));

          if (membership.length === 0) {
            ws.close(1008, "Unauthorized");
            return;
          }

          const channel = await db.query.channels.findFirst({
            where: and(eq(channels.id, channelId), eq(channels.serverId, serverId)),
            columns: { id: true },
          });

          if (!channel) {
            ws.close(1008, "Channel not found");
            return;
          }

          subscribeToChannel(channelId, ws.raw as WebSocket);
        })();
      },
      onClose: (_evt: CloseEvent, ws: WSContext) => {
        if (subscriptionId) {
          unsubscribeFromChannel(subscriptionId, ws.raw as WebSocket);
        }
      },
      onMessage: (evt: MessageEvent, ws: WSContext) => {
        if (evt.data === "ping") {
          ws.send("pong");
        }
      },
    };
  }),
);

const port = Number(process.env.PORT ?? 3001);

console.log(`API server listening on http://localhost:${port}`);

export default {
  port,
  fetch: app.fetch,
  websocket,
};

import { channels, messages, serverMembers, servers, users } from "@whispr/db";
import { and, asc, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../lib/db";
import { requireAuth, type AuthVariables } from "../middleware/auth";
import { broadcastToChannel } from "../lib/realtime";

type AppContext = {
  Variables: AuthVariables;
};

const serverRoutes = new Hono<AppContext>();

function slugifyServerName(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function normalizeChannelName(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-_]/g, "")
    .slice(0, 32);
}

async function createUniqueServerSlug(name: string) {
  const baseSlug = slugifyServerName(name) || "server";
  let candidate = baseSlug;
  let counter = 1;

  while (true) {
    const existingServer = await db.query.servers.findFirst({
      where: eq(servers.slug, candidate),
      columns: { id: true },
    });

    if (!existingServer) {
      return candidate;
    }

    counter += 1;
    candidate = `${baseSlug}-${counter}`;
  }
}

serverRoutes.use("*", requireAuth);

serverRoutes.get("/", async (c) => {
  const authUser = c.get("authUser");
  const membershipRows = await db
    .select({
      membershipRole: serverMembers.role,
      serverId: servers.id,
      serverName: servers.name,
      serverSlug: servers.slug,
      serverDescription: servers.description,
      serverInviteCode: servers.inviteCode,
      serverOwnerId: servers.ownerId,
      serverCreatedAt: servers.createdAt,
      channelId: channels.id,
      channelName: channels.name,
      channelDescription: channels.description,
      channelType: channels.type,
      channelCreatedAt: channels.createdAt,
    })
    .from(serverMembers)
    .innerJoin(servers, eq(serverMembers.serverId, servers.id))
    .leftJoin(channels, eq(channels.serverId, servers.id))
    .where(eq(serverMembers.userId, authUser.id))
    .orderBy(asc(servers.createdAt), asc(channels.createdAt));

  const groupedServers = new Map<string, {
    id: string;
    name: string;
    slug: string;
    inviteCode: string;
    description: string | null;
    ownerId: string;
    membershipRole: string;
    createdAt: Date;
    channels: Array<{
      id: string;
      name: string;
      description: string | null;
      type: "text" | "voice" | "video";
      createdAt: Date;
    }>;
  }>();

  for (const row of membershipRows) {
    const existingServer = groupedServers.get(row.serverId);

    if (!existingServer) {
      groupedServers.set(row.serverId, {
        id: row.serverId,
        name: row.serverName,
        slug: row.serverSlug,
        description: row.serverDescription,
        inviteCode: row.serverInviteCode,
        ownerId: row.serverOwnerId,
        membershipRole: row.membershipRole,
        createdAt: row.serverCreatedAt,
        channels: row.channelId
          ? [
              {
                id: row.channelId,
                name: row.channelName ?? "",
                description: row.channelDescription,
                type: row.channelType ?? "text",
                createdAt: row.channelCreatedAt ?? row.serverCreatedAt,
              },
            ]
          : [],
      });
      continue;
    }

    if (row.channelId) {
      existingServer.channels.push({
        id: row.channelId,
        name: row.channelName ?? "",
        description: row.channelDescription,
        type: row.channelType ?? "text",
        createdAt: row.channelCreatedAt ?? row.serverCreatedAt,
      });
    }
  }

  return c.json({ servers: Array.from(groupedServers.values()) });
});

serverRoutes.post("/", async (c) => {
  const authUser = c.get("authUser");
  const body = await c.req.json().catch(() => null);

  if (!body || typeof body !== "object") {
    return c.json({ error: "Invalid request body." }, 400);
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";

  if (name.length < 2 || name.length > 50) {
    return c.json({ error: "Server name must be between 2 and 50 characters." }, 400);
  }

  const slug = await createUniqueServerSlug(name);

  const createdServer = await db.transaction(async (tx) => {
    const createdServers = await tx
      .insert(servers)
      .values({
        name,
        slug,
        description: description || null,
        ownerId: authUser.id,
      })
      .returning();

    const server = createdServers[0];

    if (!server) {
      throw new Error("Failed to create server.");
    }

    await tx.insert(serverMembers).values({
      serverId: server.id,
      userId: authUser.id,
      role: "owner",
    });

    const createdChannels = await tx
      .insert(channels)
      .values({
        serverId: server.id,
        name: "general",
        description: "Default channel for the server.",
        type: "text",
      })
      .returning();

    return {
      ...server,
      channels: createdChannels,
      membershipRole: "owner" as const,
    };
  });

  return c.json({ server: createdServer }, 201);
});

serverRoutes.post("/join", async (c) => {
  const authUser = c.get("authUser");
  const body = await c.req.json().catch(() => null);

  if (!body || typeof body !== "object") {
    return c.json({ error: "Invalid request body." }, 400);
  }

  const inviteCode = typeof body.inviteCode === "string" ? body.inviteCode.trim() : "";

  if (!inviteCode) {
    return c.json({ error: "Invite code is required." }, 400);
  }

  const server = await db.query.servers.findFirst({
    where: eq(servers.inviteCode, inviteCode),
  });

  if (!server) {
    return c.json({ error: "Invalid invite code." }, 404);
  }

  const existingMembership = await db.query.serverMembers.findFirst({
    where: and(eq(serverMembers.serverId, server.id), eq(serverMembers.userId, authUser.id)),
    columns: { id: true },
  });

  if (existingMembership) {
    return c.json({ server }, 200);
  }

  await db.insert(serverMembers).values({
    serverId: server.id,
    userId: authUser.id,
    role: "member",
  });

  const serverWithChannels = await db
    .select({
      membershipRole: serverMembers.role,
      serverId: servers.id,
      serverName: servers.name,
      serverSlug: servers.slug,
      serverDescription: servers.description,
      serverInviteCode: servers.inviteCode,
      serverOwnerId: servers.ownerId,
      serverCreatedAt: servers.createdAt,
      channelId: channels.id,
      channelName: channels.name,
      channelDescription: channels.description,
      channelType: channels.type,
      channelCreatedAt: channels.createdAt,
    })
    .from(serverMembers)
    .innerJoin(servers, eq(serverMembers.serverId, servers.id))
    .leftJoin(channels, eq(channels.serverId, servers.id))
    .where(and(eq(serverMembers.userId, authUser.id), eq(serverMembers.serverId, server.id)))
    .orderBy(asc(channels.createdAt));

  const firstRow = serverWithChannels[0];

  if (!firstRow) {
    return c.json({ server }, 200);
  }

  const joinedServer = {
    id: firstRow.serverId,
    name: firstRow.serverName,
    slug: firstRow.serverSlug,
    description: firstRow.serverDescription,
    inviteCode: firstRow.serverInviteCode,
    ownerId: firstRow.serverOwnerId,
    membershipRole: firstRow.membershipRole,
    createdAt: firstRow.serverCreatedAt,
    channels: serverWithChannels
      .filter((row) => row.channelId)
      .map((row) => ({
        id: row.channelId!,
        name: row.channelName ?? "",
        description: row.channelDescription,
        type: row.channelType ?? "text",
        createdAt: row.channelCreatedAt ?? row.serverCreatedAt,
      })),
  };

  return c.json({ server: joinedServer }, 200);
});

serverRoutes.post("/:serverId/channels", async (c) => {
  const authUser = c.get("authUser");
  const serverId = c.req.param("serverId");
  const body = await c.req.json().catch(() => null);

  if (!body || typeof body !== "object") {
    return c.json({ error: "Invalid request body." }, 400);
  }

  const name = typeof body.name === "string" ? normalizeChannelName(body.name) : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";

  if (name.length < 2 || name.length > 32) {
    return c.json({ error: "Channel name must be between 2 and 32 characters." }, 400);
  }

  const membership = await db.query.serverMembers.findFirst({
    where: and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, authUser.id)),
    columns: {
      role: true,
    },
  });

  if (!membership) {
    return c.json({ error: "Server not found." }, 404);
  }

  if (membership.role !== "owner" && membership.role !== "admin") {
    return c.json({ error: "You do not have permission to create channels here." }, 403);
  }

  const existingChannel = await db.query.channels.findFirst({
    where: and(eq(channels.serverId, serverId), eq(channels.name, name)),
    columns: { id: true },
  });

  if (existingChannel) {
    return c.json({ error: "A channel with that name already exists in this server." }, 409);
  }

  const createdChannels = await db
    .insert(channels)
    .values({
      serverId,
      name,
      description: description || null,
      type: "text",
    })
    .returning();

  return c.json({ channel: createdChannels[0] }, 201);
});

serverRoutes.get("/:serverId/channels/:channelId/messages", async (c) => {
  const authUser = c.get("authUser");
  const serverId = c.req.param("serverId");
  const channelId = c.req.param("channelId");

  const membership = await db.query.serverMembers.findFirst({
    where: and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, authUser.id)),
    columns: { id: true },
  });

  if (!membership) {
    return c.json({ error: "Server not found." }, 404);
  }

  const channel = await db.query.channels.findFirst({
    where: and(eq(channels.id, channelId), eq(channels.serverId, serverId)),
    columns: { id: true },
  });

  if (!channel) {
    return c.json({ error: "Channel not found." }, 404);
  }

  const messageRows = await db
    .select({
      id: messages.id,
      body: messages.body,
      createdAt: messages.createdAt,
      channelId: messages.channelId,
      serverId: channels.serverId,
      authorId: users.id,
      authorUsername: users.username,
      authorDisplayName: users.displayName,
    })
    .from(messages)
    .innerJoin(channels, eq(messages.channelId, channels.id))
    .innerJoin(users, eq(messages.authorId, users.id))
    .where(eq(messages.channelId, channelId))
    .orderBy(desc(messages.createdAt))
    .limit(50);

  return c.json({ messages: messageRows.reverse() });
});

serverRoutes.post("/:serverId/channels/:channelId/messages", async (c) => {
  const authUser = c.get("authUser");
  const serverId = c.req.param("serverId");
  const channelId = c.req.param("channelId");
  const body = await c.req.json().catch(() => null);

  if (!body || typeof body !== "object") {
    return c.json({ error: "Invalid request body." }, 400);
  }

  const messageBody = typeof body.body === "string" ? body.body.trim() : "";

  if (messageBody.length < 1 || messageBody.length > 2000) {
    return c.json({ error: "Message must be between 1 and 2000 characters." }, 400);
  }

  const membership = await db.query.serverMembers.findFirst({
    where: and(eq(serverMembers.serverId, serverId), eq(serverMembers.userId, authUser.id)),
    columns: { id: true },
  });

  if (!membership) {
    return c.json({ error: "Server not found." }, 404);
  }

  const channel = await db.query.channels.findFirst({
    where: and(eq(channels.id, channelId), eq(channels.serverId, serverId)),
    columns: { id: true },
  });

  if (!channel) {
    return c.json({ error: "Channel not found." }, 404);
  }

  const createdMessages = await db
    .insert(messages)
    .values({
      channelId,
      authorId: authUser.id,
      body: messageBody,
    })
    .returning({
      id: messages.id,
      body: messages.body,
      createdAt: messages.createdAt,
    });

  const createdMessage = createdMessages[0];

  if (!createdMessage) {
    return c.json({ error: "Failed to create message." }, 500);
  }

  const payload = {
    type: "message.created",
    data: {
      id: createdMessage.id,
      body: createdMessage.body,
      createdAt: createdMessage.createdAt,
      channelId,
      serverId,
      authorId: authUser.id,
      authorUsername: authUser.username,
      authorDisplayName: authUser.displayName,
    },
  };

  broadcastToChannel(channelId, payload);

  return c.json({
    message: {
      ...createdMessage,
      channelId,
      serverId,
      authorId: authUser.id,
      authorUsername: authUser.username,
      authorDisplayName: authUser.displayName,
    },
  }, 201);
});

export { serverRoutes };

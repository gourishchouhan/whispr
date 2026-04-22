import { channels, serverMembers, servers } from "@whispr/db";
import { and, asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../lib/db";
import { requireAuth, type AuthVariables } from "../middleware/auth";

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

export { serverRoutes };

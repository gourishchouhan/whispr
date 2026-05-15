import {
  directConversations,
  directMessages,
  friendships,
  users,
} from "@whispr/db";
import { and, asc, desc, eq, ilike, inArray, lt, ne, or } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../lib/db";
import { broadcastToChannel } from "../lib/realtime";
import { requireAuth, type AuthVariables } from "../middleware/auth";

type AppContext = {
  Variables: AuthVariables;
};

type FriendProfile = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  conversationId: string | null;
};

function getOrderedUserPair(firstUserId: string, secondUserId: string) {
  return firstUserId < secondUserId
    ? { userOneId: firstUserId, userTwoId: secondUserId }
    : { userOneId: secondUserId, userTwoId: firstUserId };
}

async function ensureDirectConversation(firstUserId: string, secondUserId: string) {
  const pair = getOrderedUserPair(firstUserId, secondUserId);

  const existingConversation = await db.query.directConversations.findFirst({
    where: and(
      eq(directConversations.userOneId, pair.userOneId),
      eq(directConversations.userTwoId, pair.userTwoId),
    ),
  });

  if (existingConversation) {
    return existingConversation;
  }

  const createdConversations = await db
    .insert(directConversations)
    .values(pair)
    .returning();

  return createdConversations[0] ?? null;
}

async function getFriendOverview(authUserId: string) {
  const friendshipRows = await db.query.friendships.findMany({
    where: or(eq(friendships.requesterId, authUserId), eq(friendships.addresseeId, authUserId)),
    orderBy: [desc(friendships.updatedAt), asc(friendships.createdAt)],
  });

  const relatedUserIds = Array.from(
    new Set(
      friendshipRows.map((row) =>
        row.requesterId === authUserId ? row.addresseeId : row.requesterId,
      ),
    ),
  );

  const relatedUsers = relatedUserIds.length
    ? await db
        .select({
          id: users.id,
          username: users.username,
          displayName: users.displayName,
          avatarUrl: users.avatarUrl,
        })
        .from(users)
        .where(inArray(users.id, relatedUserIds))
    : [];

  const userMap = new Map(relatedUsers.map((user) => [user.id, user]));

  const conversationRows = relatedUserIds.length
    ? await db.query.directConversations.findMany({
        where: or(
          and(eq(directConversations.userOneId, authUserId), inArray(directConversations.userTwoId, relatedUserIds)),
          and(eq(directConversations.userTwoId, authUserId), inArray(directConversations.userOneId, relatedUserIds)),
        ),
      })
    : [];

  const conversationByFriendId = new Map<string, string>();

  for (const conversation of conversationRows) {
    const friendId = conversation.userOneId === authUserId ? conversation.userTwoId : conversation.userOneId;
    conversationByFriendId.set(friendId, conversation.id);
  }

  const friends: FriendProfile[] = [];
  const incomingRequests: Array<{
    id: string;
    user: Omit<FriendProfile, "conversationId">;
  }> = [];
  const outgoingRequests: Array<{
    id: string;
    user: Omit<FriendProfile, "conversationId">;
  }> = [];

  for (const friendship of friendshipRows) {
    const friendId = friendship.requesterId === authUserId ? friendship.addresseeId : friendship.requesterId;
    const friend = userMap.get(friendId);

    if (!friend) {
      continue;
    }

    if (friendship.status === "accepted") {
      friends.push({
        ...friend,
        conversationId: conversationByFriendId.get(friendId) ?? null,
      });
      continue;
    }

    const requestRecord = {
      id: friendship.id,
      user: friend,
    };

    if (friendship.addresseeId === authUserId) {
      incomingRequests.push(requestRecord);
    } else {
      outgoingRequests.push(requestRecord);
    }
  }

  friends.sort((first, second) => first.displayName.localeCompare(second.displayName));
  incomingRequests.sort((first, second) => first.user.displayName.localeCompare(second.user.displayName));
  outgoingRequests.sort((first, second) => first.user.displayName.localeCompare(second.user.displayName));

  return {
    friends,
    incomingRequests,
    outgoingRequests,
  };
}

const socialRoutes = new Hono<AppContext>();

socialRoutes.use("*", requireAuth);

socialRoutes.get("/users/search", async (c) => {
  const authUser = c.get("authUser");
  const query = c.req.query("q")?.trim() ?? "";

  if (query.length < 1) {
    return c.json({ users: [] });
  }

  const matchedUsers = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
    })
    .from(users)
    .where(and(ne(users.id, authUser.id), ilike(users.username, `%${query}%`)))
    .orderBy(asc(users.username))
    .limit(10);

  const matchedIds = matchedUsers.map((user) => user.id);

  const relationshipRows = matchedIds.length
    ? await db.query.friendships.findMany({
        where: or(
          and(eq(friendships.requesterId, authUser.id), inArray(friendships.addresseeId, matchedIds)),
          and(eq(friendships.addresseeId, authUser.id), inArray(friendships.requesterId, matchedIds)),
        ),
      })
    : [];

  const relationshipStatus = new Map<string, "none" | "incoming_pending" | "outgoing_pending" | "friends">();

  for (const user of matchedUsers) {
    relationshipStatus.set(user.id, "none");
  }

  for (const relationship of relationshipRows) {
    const relatedUserId = relationship.requesterId === authUser.id ? relationship.addresseeId : relationship.requesterId;

    if (relationship.status === "accepted") {
      relationshipStatus.set(relatedUserId, "friends");
      continue;
    }

    relationshipStatus.set(
      relatedUserId,
      relationship.requesterId === authUser.id ? "outgoing_pending" : "incoming_pending",
    );
  }

  return c.json({
    users: matchedUsers.map((user) => ({
      ...user,
      relationship: relationshipStatus.get(user.id) ?? "none",
    })),
  });
});

socialRoutes.get("/friends", async (c) => {
  return c.json(await getFriendOverview(c.get("authUser").id));
});

socialRoutes.post("/friends/requests", async (c) => {
  const authUser = c.get("authUser");
  const body = await c.req.json().catch(() => null);

  if (!body || typeof body !== "object") {
    return c.json({ error: "Invalid request body." }, 400);
  }

  const targetUserId = typeof body.userId === "string" ? body.userId : "";

  if (!targetUserId) {
    return c.json({ error: "User id is required." }, 400);
  }

  if (targetUserId === authUser.id) {
    return c.json({ error: "You cannot send a friend request to yourself." }, 400);
  }

  const targetUser = await db.query.users.findFirst({
    where: eq(users.id, targetUserId),
    columns: { id: true },
  });

  if (!targetUser) {
    return c.json({ error: "User not found." }, 404);
  }

  const existingRelationship = await db.query.friendships.findFirst({
    where: or(
      and(eq(friendships.requesterId, authUser.id), eq(friendships.addresseeId, targetUserId)),
      and(eq(friendships.requesterId, targetUserId), eq(friendships.addresseeId, authUser.id)),
    ),
  });

  if (existingRelationship?.status === "accepted") {
    return c.json({ error: "You are already friends with this user." }, 409);
  }

  if (existingRelationship?.status === "pending") {
    if (existingRelationship.addresseeId === authUser.id) {
      await db
        .update(friendships)
        .set({ status: "accepted", updatedAt: new Date() })
        .where(eq(friendships.id, existingRelationship.id));

      const conversation = await ensureDirectConversation(authUser.id, targetUserId);

      return c.json({ ok: true, accepted: true, conversationId: conversation?.id ?? null });
    }

    return c.json({ error: "Friend request already sent." }, 409);
  }

  await db.insert(friendships).values({
    requesterId: authUser.id,
    addresseeId: targetUserId,
  });

  return c.json({ ok: true }, 201);
});

socialRoutes.post("/friends/requests/:requestId/accept", async (c) => {
  const authUser = c.get("authUser");
  const requestId = c.req.param("requestId");

  const request = await db.query.friendships.findFirst({
    where: and(eq(friendships.id, requestId), eq(friendships.addresseeId, authUser.id)),
  });

  if (!request || request.status !== "pending") {
    return c.json({ error: "Friend request not found." }, 404);
  }

  await db
    .update(friendships)
    .set({ status: "accepted", updatedAt: new Date() })
    .where(eq(friendships.id, request.id));

  const conversation = await ensureDirectConversation(authUser.id, request.requesterId);

  return c.json({
    ok: true,
    conversationId: conversation?.id ?? null,
  });
});

socialRoutes.get("/direct-chats/:conversationId/messages", async (c) => {
  const authUser = c.get("authUser");
  const conversationId = c.req.param("conversationId");
  const before = c.req.query("before")?.trim();
  const parsedLimit = Number(c.req.query("limit") ?? 50);
  const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 100) : 50;
  const beforeDate = before ? new Date(before) : null;

  if (before && (!beforeDate || Number.isNaN(beforeDate.getTime()))) {
    return c.json({ error: "Invalid before cursor." }, 400);
  }

  const conversation = await db.query.directConversations.findFirst({
    where: and(
      eq(directConversations.id, conversationId),
      or(
        eq(directConversations.userOneId, authUser.id),
        eq(directConversations.userTwoId, authUser.id),
      ),
    ),
  });

  if (!conversation) {
    return c.json({ error: "Conversation not found." }, 404);
  }

  const messageRows = await db
    .select({
      id: directMessages.id,
      body: directMessages.body,
      createdAt: directMessages.createdAt,
      conversationId: directMessages.conversationId,
      authorId: users.id,
      authorUsername: users.username,
      authorDisplayName: users.displayName,
    })
    .from(directMessages)
    .innerJoin(users, eq(directMessages.authorId, users.id))
    .where(
      beforeDate
        ? and(eq(directMessages.conversationId, conversationId), lt(directMessages.createdAt, beforeDate))
        : eq(directMessages.conversationId, conversationId),
    )
    .orderBy(desc(directMessages.createdAt))
    .limit(limit + 1);

  const hasMore = messageRows.length > limit;
  const pageRows = hasMore ? messageRows.slice(0, limit) : messageRows;
  const messagesPage = pageRows.reverse();
  const nextCursor = hasMore ? messagesPage[0]?.createdAt.toISOString() ?? null : null;

  return c.json({ messages: messagesPage, nextCursor });
});

socialRoutes.post("/direct-chats/:conversationId/messages", async (c) => {
  const authUser = c.get("authUser");
  const conversationId = c.req.param("conversationId");
  const body = await c.req.json().catch(() => null);

  if (!body || typeof body !== "object") {
    return c.json({ error: "Invalid request body." }, 400);
  }

  const messageBody = typeof body.body === "string" ? body.body.trim() : "";

  if (messageBody.length < 1 || messageBody.length > 2000) {
    return c.json({ error: "Message must be between 1 and 2000 characters." }, 400);
  }

  const conversation = await db.query.directConversations.findFirst({
    where: and(
      eq(directConversations.id, conversationId),
      or(
        eq(directConversations.userOneId, authUser.id),
        eq(directConversations.userTwoId, authUser.id),
      ),
    ),
  });

  if (!conversation) {
    return c.json({ error: "Conversation not found." }, 404);
  }

  const createdMessages = await db
    .insert(directMessages)
    .values({
      conversationId,
      authorId: authUser.id,
      body: messageBody,
    })
    .returning({
      id: directMessages.id,
      body: directMessages.body,
      createdAt: directMessages.createdAt,
    });

  await db
    .update(directConversations)
    .set({ updatedAt: new Date() })
    .where(eq(directConversations.id, conversationId));

  const createdMessage = createdMessages[0];

  if (!createdMessage) {
    return c.json({ error: "Failed to create message." }, 500);
  }

  const payload = {
    type: "direct-message.created",
    data: {
      id: createdMessage.id,
      body: createdMessage.body,
      createdAt: createdMessage.createdAt,
      conversationId,
      authorId: authUser.id,
      authorUsername: authUser.username,
      authorDisplayName: authUser.displayName,
    },
  };

  broadcastToChannel(conversationId, payload);

  return c.json({
    message: {
      ...createdMessage,
      conversationId,
      authorId: authUser.id,
      authorUsername: authUser.username,
      authorDisplayName: authUser.displayName,
    },
  }, 201);
});

export { socialRoutes };

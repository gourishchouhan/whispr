import { getApiUrl } from "./api";

export type DirectChatMessage = {
  id: string;
  body: string;
  createdAt: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  conversationId: string;
};

export type FriendProfile = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  conversationId: string | null;
};

export type FriendRequest = {
  id: string;
  user: Omit<FriendProfile, "conversationId">;
};

export type UserSearchResult = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  relationship: "none" | "incoming_pending" | "outgoing_pending" | "friends";
};

export type WorkspaceChannel = {
  id: string;
  name: string;
  description: string | null;
  type: "text" | "voice" | "video";
  createdAt: string;
};

export type WorkspaceServer = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  inviteCode: string;
  ownerId: string;
  membershipRole: string;
  createdAt: string;
  channels: WorkspaceChannel[];
};

type FriendOverviewResponse = {
  friends: FriendProfile[];
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
};

type UserSearchResponse = {
  users: UserSearchResult[];
};

type MessageListResponse = {
  messages: DirectChatMessage[];
  nextCursor: string | null;
};

type MessageResponse = {
  message: DirectChatMessage;
};

type AcceptFriendRequestResponse = {
  ok: true;
  conversationId: string | null;
};

type ServerListResponse = {
  servers: WorkspaceServer[];
};

async function readResponse<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => null)) as { error?: string } | T | null;

  if (!response.ok) {
    const message = data && typeof data === "object" && "error" in data ? data.error : "Request failed.";
    throw new Error(message);
  }

  return data as T;
}

export async function listFriends() {
  const response = await fetch(getApiUrl("/friends"), {
    credentials: "include",
    cache: "no-store",
  });

  return readResponse<FriendOverviewResponse>(response);
}

export async function searchUsers(query: string) {
  const url = new URL(getApiUrl("/users/search"));
  url.searchParams.set("q", query);

  const response = await fetch(url.toString(), {
    credentials: "include",
    cache: "no-store",
  });

  return readResponse<UserSearchResponse>(response);
}

export async function sendFriendRequest(userId: string) {
  const response = await fetch(getApiUrl("/friends/requests"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify({ userId }),
  });

  return readResponse<{ ok: true; accepted?: boolean; conversationId?: string | null }>(response);
}

export async function acceptFriendRequest(requestId: string) {
  const response = await fetch(getApiUrl(`/friends/requests/${requestId}/accept`), {
    method: "POST",
    credentials: "include",
  });

  return readResponse<AcceptFriendRequestResponse>(response);
}

export async function listDirectMessages(conversationId: string, options?: { before?: string | null; limit?: number }) {
  const url = new URL(getApiUrl(`/direct-chats/${conversationId}/messages`));

  if (options?.before) {
    url.searchParams.set("before", options.before);
  }

  if (options?.limit) {
    url.searchParams.set("limit", String(options.limit));
  }

  const response = await fetch(url.toString(), {
    credentials: "include",
    cache: "no-store",
  });

  return readResponse<MessageListResponse>(response);
}

export async function createDirectMessage(conversationId: string, payload: { body: string }) {
  const response = await fetch(getApiUrl(`/direct-chats/${conversationId}/messages`), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify(payload),
  });

  return readResponse<MessageResponse>(response);
}

export async function listServers() {
  const response = await fetch(getApiUrl("/servers"), {
    credentials: "include",
    cache: "no-store",
  });

  return readResponse<ServerListResponse>(response);
}

import { getApiUrl } from "./api";

export type WorkspaceChannel = {
  id: string;
  name: string;
  description: string | null;
  type: "text" | "voice" | "video";
  createdAt: string;
};

export type WorkspaceMessage = {
  id: string;
  body: string;
  createdAt: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  channelId: string;
  serverId: string;
};

export type WorkspaceServer = {
  id: string;
  name: string;
  slug: string;
  inviteCode: string;
  description: string | null;
  ownerId: string;
  membershipRole: "owner" | "admin" | "member";
  createdAt: string;
  channels: WorkspaceChannel[];
};

type ServerListResponse = {
  servers: WorkspaceServer[];
};

type ServerResponse = {
  server: WorkspaceServer;
};

type ChannelResponse = {
  channel: WorkspaceChannel;
};

type JoinServerResponse = {
  server: WorkspaceServer;
};

type MessageListResponse = {
  messages: WorkspaceMessage[];
};

type MessageResponse = {
  message: WorkspaceMessage;
};

async function readResponse<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => null)) as { error?: string } | T | null;

  if (!response.ok) {
    const message = data && typeof data === "object" && "error" in data ? data.error : "Request failed.";
    throw new Error(message);
  }

  return data as T;
}

export async function listServers() {
  const response = await fetch(getApiUrl("/servers"), {
    credentials: "include",
    cache: "no-store",
  });

  return readResponse<ServerListResponse>(response);
}

export async function createServer(payload: { name: string; description?: string }) {
  const response = await fetch(getApiUrl("/servers"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify(payload),
  });

  return readResponse<ServerResponse>(response);
}

export async function createChannel(serverId: string, payload: { name: string; description?: string }) {
  const response = await fetch(getApiUrl(`/servers/${serverId}/channels`), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify(payload),
  });

  return readResponse<ChannelResponse>(response);
}

export async function joinServer(inviteCode: string) {
  const response = await fetch(getApiUrl("/servers/join"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify({ inviteCode }),
  });

  return readResponse<JoinServerResponse>(response);
}

export async function listMessages(serverId: string, channelId: string) {
  const response = await fetch(getApiUrl(`/servers/${serverId}/channels/${channelId}/messages`), {
    credentials: "include",
    cache: "no-store",
  });

  return readResponse<MessageListResponse>(response);
}

export async function createMessage(serverId: string, channelId: string, payload: { body: string }) {
  const response = await fetch(getApiUrl(`/servers/${serverId}/channels/${channelId}/messages`), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify(payload),
  });

  return readResponse<MessageResponse>(response);
}

import { getApiUrl } from "./api";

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

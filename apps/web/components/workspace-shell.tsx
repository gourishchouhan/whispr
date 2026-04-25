"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { getCurrentUser, logout } from "../lib/auth";
import {
  createChannel,
  createServer,
  joinServer,
  listServers,
  listMessages,
  createMessage,
  type WorkspaceMessage,
  type WorkspaceChannel,
  type WorkspaceServer,
} from "../lib/workspace";
import { useRouter } from "next/navigation";
import { getWebSocketBaseUrl } from "../lib/api";

type WorkspaceState = {
  servers: WorkspaceServer[];
  selectedServerId: string | null;
  selectedChannelId: string | null;
  messages: WorkspaceMessage[];
};

const initialState: WorkspaceState = {
  servers: [],
  selectedServerId: null,
  selectedChannelId: null,
  messages: [],
};

export function WorkspaceShell() {
  const router = useRouter();
  const [state, setState] = useState<WorkspaceState>(initialState);
  const [userName, setUserName] = useState<string | null>(null);
  const [serverForm, setServerForm] = useState({ name: "", description: "" });
  const [channelForm, setChannelForm] = useState({ name: "", description: "" });
  const [messageForm, setMessageForm] = useState({ body: "" });
  const [inviteForm, setInviteForm] = useState({ code: "" });
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [socketState, setSocketState] = useState<"idle" | "connected" | "disconnected">("idle");
  const [wsToken, setWsToken] = useState<string | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const shouldReconnectRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function loadWorkspace() {
      try {
        const [authResponse, serverList] = await Promise.all([getCurrentUser(), listServers()]);
        const { user } = authResponse;

        if (cancelled) {
          return;
        }

        const servers = serverList.servers;
        const firstServer = servers[0] ?? null;
        const firstChannel = firstServer?.channels[0] ?? null;

        const messages = firstServer && firstChannel
          ? (await listMessages(firstServer.id, firstChannel.id)).messages
          : [];

        setUserName(user.displayName);
        setWsToken(authResponse.wsToken ?? null);
        setState({
          servers,
          selectedServerId: firstServer?.id ?? null,
          selectedChannelId: firstChannel?.id ?? null,
          messages,
        });
      } catch {
        if (!cancelled) {
          router.replace("/login");
        }
      }
    }

    void loadWorkspace();

    return () => {
      cancelled = true;
    };
  }, [router]);

  const selectedServer = useMemo(
    () => state.servers.find((server) => server.id === state.selectedServerId) ?? null,
    [state.servers, state.selectedServerId],
  );

  const selectedChannel = useMemo(
    () =>
      selectedServer?.channels.find((channel) => channel.id === state.selectedChannelId) ?? null,
    [selectedServer, state.selectedChannelId],
  );

  useEffect(() => {
    if (!selectedServer || !selectedChannel) {
      shouldReconnectRef.current = false;

      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }

      setSocketState("idle");
      return;
    }

    if (!wsToken) {
      setSocketState("idle");
      return;
    }

    const wsBaseUrl = getWebSocketBaseUrl();
    const wsUrl = new URL("/ws", wsBaseUrl);
    wsUrl.searchParams.set("serverId", selectedServer.id);
    wsUrl.searchParams.set("channelId", selectedChannel.id);
    wsUrl.searchParams.set("wsToken", wsToken);

    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }

    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }

    shouldReconnectRef.current = true;

    function connect() {
      if (!shouldReconnectRef.current) {
        return;
      }

      const socket = new WebSocket(wsUrl.toString());
      socketRef.current = socket;

      socket.addEventListener("error", () => {
        setSocketState("disconnected");
      });

      socket.addEventListener("open", () => {
        setSocketState("connected");
      });

      socket.addEventListener("message", (event) => {
        if (!event.data || typeof event.data !== "string") {
          return;
        }

        try {
          const payload = JSON.parse(event.data) as { type?: string; data?: WorkspaceMessage };

          if (payload.type === "message.created" && payload.data) {
            setState((current) => {
              if (current.selectedChannelId !== payload.data?.channelId) {
                return current;
              }

              if (current.messages.some((message) => message.id === payload.data?.id)) {
                return current;
              }

              return {
                ...current,
                messages: [...current.messages, payload.data],
              };
            });
          }
        } catch {
          // ignore invalid messages
        }
      });

      socket.addEventListener("close", () => {
        setSocketState("disconnected");

        if (socketRef.current === socket) {
          socketRef.current = null;
        }

        if (reconnectTimerRef.current) {
          window.clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = null;
        }

        if (shouldReconnectRef.current) {
          reconnectTimerRef.current = window.setTimeout(connect, 1000);
        }
      });
    }

    connect();

    return () => {
      shouldReconnectRef.current = false;

      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [selectedServer, selectedChannel, wsToken]);

  function handleSelectServer(serverId: string) {
    const server = state.servers.find((item) => item.id === serverId) ?? null;
    const firstChannel = server?.channels[0] ?? null;

    if (!firstChannel) {
      setState((current) => ({
        ...current,
        selectedServerId: serverId,
        selectedChannelId: null,
        messages: [],
      }));
      return;
    }

    const channelId = firstChannel.id;

    startTransition(async () => {
      try {
        const messageList = await listMessages(serverId, channelId);
        setState((current) => ({
          ...current,
          selectedServerId: serverId,
          selectedChannelId: channelId,
          messages: messageList.messages,
        }));
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Failed to load messages.");
      }
    });
  }

  function handleSelectChannel(channelId: string) {
    const serverId = state.selectedServerId;

    if (!serverId) {
      return;
    }

    startTransition(async () => {
      try {
        const messageList = await listMessages(serverId, channelId);
        setState((current) => ({
          ...current,
          selectedChannelId: channelId,
          messages: messageList.messages,
        }));
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Failed to load messages.");
      }
    });
  }

  function handleCreateServer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    startTransition(async () => {
      try {
        const response = await createServer({
          name: serverForm.name,
          description: serverForm.description || undefined,
        });

        const createdServer = response.server;
        const firstChannel = createdServer.channels[0] ?? null;

        setServerForm({ name: "", description: "" });
        setState((current) => ({
          servers: [...current.servers, createdServer],
          selectedServerId: createdServer.id,
          selectedChannelId: firstChannel?.id ?? null,
          messages: [],
        }));
      } catch (creationError) {
        setError(creationError instanceof Error ? creationError.message : "Failed to create server.");
      }
    });
  }

  function handleJoinServer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const inviteCode = inviteForm.code.trim();

    if (!inviteCode) {
      setError("Invite code is required.");
      return;
    }

    startTransition(async () => {
      try {
        const response = await joinServer(inviteCode);
        const joinedServer = response.server;
        const firstChannel = joinedServer.channels[0] ?? null;

        setInviteForm({ code: "" });
        setState((current) => {
          const existing = current.servers.some((server) => server.id === joinedServer.id);
          const servers = existing
            ? current.servers.map((server) => (server.id === joinedServer.id ? joinedServer : server))
            : [...current.servers, joinedServer];

          return {
            ...current,
            servers,
            selectedServerId: joinedServer.id,
            selectedChannelId: firstChannel?.id ?? null,
            messages: [],
          };
        });
      } catch (joinError) {
        setError(joinError instanceof Error ? joinError.message : "Failed to join server.");
      }
    });
  }

  function handleCreateChannel(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!selectedServer) {
      setError("Select a server before creating a channel.");
      return;
    }

    startTransition(async () => {
      try {
        const response = await createChannel(selectedServer.id, {
          name: channelForm.name,
          description: channelForm.description || undefined,
        });

        const createdChannel = response.channel;

        setChannelForm({ name: "", description: "" });
        setState((current) => ({
          ...current,
          servers: current.servers.map((server) =>
            server.id === selectedServer.id
              ? {
                  ...server,
                  channels: [...server.channels, createdChannel],
                }
              : server,
          ),
          selectedChannelId: createdChannel.id,
          messages: [],
        }));
      } catch (creationError) {
        setError(creationError instanceof Error ? creationError.message : "Failed to create channel.");
      }
    });
  }

  function handleLogout() {
    setError(null);

    startTransition(async () => {
      try {
        await logout();
        router.push("/login");
        router.refresh();
      } catch (logoutError) {
        setError(logoutError instanceof Error ? logoutError.message : "Failed to log out.");
      }
    });
  }

  function handleSendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!selectedServer || !selectedChannel) {
      setError("Select a channel before sending a message.");
      return;
    }

    const body = messageForm.body.trim();

    if (!body) {
      return;
    }

    startTransition(async () => {
      try {
        const response = await createMessage(selectedServer.id, selectedChannel.id, { body });
        setMessageForm({ body: "" });
        setState((current) => {
          if (current.selectedChannelId !== response.message.channelId) {
            return current;
          }

          if (current.messages.some((message) => message.id === response.message.id)) {
            return current;
          }

          return {
            ...current,
            messages: [...current.messages, response.message],
          };
        });
      } catch (creationError) {
        setError(creationError instanceof Error ? creationError.message : "Failed to send message.");
      }
    });
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <header className="border-b border-white/12 px-5 py-4 sm:px-8">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Whispr</p>
            <p className="mt-1 text-sm text-white/62">Signed in as {userName ?? "..."}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={isPending}
            className="border border-white/15 px-3 py-2 text-xs font-medium uppercase tracking-[0.16em] text-white transition hover:border-white hover:bg-white/6 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending ? "Signing out..." : "Log out"}
          </button>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-7xl gap-px border-x border-white/12 bg-white/12 lg:min-h-[calc(100vh-73px)] lg:grid-cols-[220px_240px_minmax(0,1fr)]">
        <aside className="bg-black p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Servers</h2>
          </div>
          <div className="mt-4 space-y-1">
            {state.servers.length === 0 ? (
              <p className="text-sm text-white/45">No servers yet.</p>
            ) : (
              state.servers.map((server) => (
                <button
                  key={server.id}
                  type="button"
                  onClick={() => handleSelectServer(server.id)}
                  className={`w-full border px-3 py-2 text-left text-sm transition ${
                    server.id === state.selectedServerId
                      ? "border-white bg-white text-black"
                      : "border-transparent text-white/72 hover:border-white/15 hover:bg-white/6 hover:text-white"
                  }`}
                >
                  {server.name}
                </button>
              ))
            )}
          </div>

          <form onSubmit={handleCreateServer} className="mt-6 space-y-2">
            <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Create server</h3>
            <input
              className="w-full border border-white/15 bg-black px-3 py-2 text-sm text-white outline-none transition focus:border-white"
              value={serverForm.name}
              onChange={(event) => setServerForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Server name"
              required
            />
            <input
              className="w-full border border-white/15 bg-black px-3 py-2 text-sm text-white outline-none transition focus:border-white"
              value={serverForm.description}
              onChange={(event) =>
                setServerForm((current) => ({ ...current, description: event.target.value }))
              }
              placeholder="Description (optional)"
            />
            <button
              type="submit"
              disabled={isPending}
              className="w-full border border-white bg-white px-3 py-2 text-xs font-medium uppercase tracking-[0.16em] text-black transition hover:bg-transparent hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPending ? "Working..." : "Add server"}
            </button>
          </form>

          <form onSubmit={handleJoinServer} className="mt-6 space-y-2">
            <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Join with invite</h3>
            <input
              className="w-full border border-white/15 bg-black px-3 py-2 text-sm text-white outline-none transition focus:border-white"
              value={inviteForm.code}
              onChange={(event) => setInviteForm({ code: event.target.value })}
              placeholder="Paste invite code"
              required
            />
            <button
              type="submit"
              disabled={isPending}
              className="w-full border border-white/15 px-3 py-2 text-xs font-medium uppercase tracking-[0.16em] text-white transition hover:border-white hover:bg-white/6 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPending ? "Joining..." : "Join server"}
            </button>
          </form>
        </aside>

        <aside className="bg-black p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Channels</h2>
            <span className="text-xs text-white/45">
              {selectedServer ? selectedServer.name : "No server"}
            </span>
          </div>
          <div className="mt-4 space-y-1">
            {selectedServer?.channels.length ? (
              selectedServer.channels.map((channel) => (
                <button
                  key={channel.id}
                  type="button"
                  onClick={() => handleSelectChannel(channel.id)}
                  className={`w-full border px-3 py-2 text-left text-sm transition ${
                    channel.id === state.selectedChannelId
                      ? "border-white bg-white text-black"
                      : "border-transparent text-white/72 hover:border-white/15 hover:bg-white/6 hover:text-white"
                  }`}
                >
                  # {channel.name}
                </button>
              ))
            ) : (
              <p className="text-sm text-white/45">No channels yet.</p>
            )}
          </div>

          <form onSubmit={handleCreateChannel} className="mt-6 space-y-2">
            <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Create channel</h3>
            <input
              className="w-full border border-white/15 bg-black px-3 py-2 text-sm text-white outline-none transition focus:border-white"
              value={channelForm.name}
              onChange={(event) => setChannelForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Channel name"
              required
            />
            <input
              className="w-full border border-white/15 bg-black px-3 py-2 text-sm text-white outline-none transition focus:border-white"
              value={channelForm.description}
              onChange={(event) =>
                setChannelForm((current) => ({ ...current, description: event.target.value }))
              }
              placeholder="Description (optional)"
            />
            <button
              type="submit"
              disabled={isPending || !selectedServer}
              className="w-full border border-white bg-white px-3 py-2 text-xs font-medium uppercase tracking-[0.16em] text-black transition hover:bg-transparent hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPending ? "Working..." : "Add channel"}
            </button>
          </form>
        </aside>

        <section className="flex min-h-[60vh] flex-col bg-black p-5 sm:p-6">
          <div className="border-b border-white/12 pb-4">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Channel</p>
            <h2 className="mt-3 text-3xl font-medium tracking-[-0.04em] text-white">
              {selectedChannel ? `# ${selectedChannel.name}` : "Select a channel"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-white/62">
              {selectedChannel?.description || "This is where messages will live next."}
            </p>
            {selectedServer ? (
              <div className="mt-4 border border-white/12 px-3 py-2 text-xs text-white/72">
                Invite code: <span className="font-medium text-white">{selectedServer.inviteCode}</span>
              </div>
            ) : null}
          </div>

          <div className="mt-6 flex-1 overflow-y-auto border border-white/12 p-5">
            {state.messages.length === 0 ? (
              <p className="text-sm text-white/45">No messages yet. Start the conversation below.</p>
            ) : (
              <div className="space-y-5">
                {state.messages.map((message) => (
                  <div key={message.id} className="border-b border-white/10 pb-4 last:border-b-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-white/45">
                      <span className="font-medium text-white">{message.authorDisplayName}</span>
                      <span>@{message.authorUsername}</span>
                      <span>{new Date(message.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="mt-2 text-sm leading-7 text-white/84">{message.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 flex items-center gap-2 text-xs text-white/45">
            <span
              className={`inline-flex h-2 w-2 rounded-full ${
                socketState === "connected" ? "bg-white" : "bg-white/35"
              }`}
            />
            <span>
              {socketState === "connected" ? "Live updates connected" : "Reconnecting to live updates"}
            </span>
          </div>

          <form onSubmit={handleSendMessage} className="mt-4 flex flex-col gap-3">
            <label className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">
              Message
            </label>
            <textarea
              className="min-h-[112px] w-full resize-none border border-white/15 bg-black px-4 py-3 text-sm leading-6 text-white outline-none transition focus:border-white"
              value={messageForm.body}
              onChange={(event) => setMessageForm({ body: event.target.value })}
              placeholder={selectedChannel ? `Message #${selectedChannel.name}` : "Select a channel first"}
              disabled={!selectedChannel || isPending}
            />
            <button
              type="submit"
              disabled={!selectedChannel || isPending}
              className="self-end border border-white bg-white px-4 py-2 text-xs font-medium uppercase tracking-[0.16em] text-black transition hover:bg-transparent hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPending ? "Sending..." : "Send"}
            </button>
          </form>

          {error ? <p className="mt-4 text-sm text-white">{error}</p> : null}
        </section>
      </div>
    </div>
  );
}

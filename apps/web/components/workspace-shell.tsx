"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { getCurrentUser, logout, type AuthUser } from "../lib/auth";
import {
  acceptFriendRequest,
  createDirectMessage,
  listServers,
  listDirectMessages,
  listFriends,
  searchUsers,
  sendFriendRequest,
  type DirectChatMessage,
  type FriendProfile,
  type FriendRequest,
  type UserSearchResult,
  type WorkspaceServer,
} from "../lib/workspace";
import { useRouter } from "next/navigation";
import { getWebSocketBaseUrl } from "../lib/api";

type WorkspaceState = {
  friends: FriendProfile[];
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
  selectedConversationId: string | null;
  selectedServerId: string | null;
  messages: DirectChatMessage[];
  nextMessageCursor: string | null;
  searchResults: UserSearchResult[];
  servers: WorkspaceServer[];
};

const initialState: WorkspaceState = {
  friends: [],
  incomingRequests: [],
  outgoingRequests: [],
  selectedConversationId: null,
  selectedServerId: null,
  messages: [],
  nextMessageCursor: null,
  searchResults: [],
  servers: [],
};

type WorkspaceView = "direct" | "servers";

export function WorkspaceShell() {
  const router = useRouter();
  const [state, setState] = useState<WorkspaceState>(initialState);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [activeView, setActiveView] = useState<WorkspaceView>("direct");
  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState(true);
  const [messageForm, setMessageForm] = useState({ body: "" });
  const [searchForm, setSearchForm] = useState({ query: "" });
  const [error, setError] = useState<string | null>(null);
  const [isLoadingOlderMessages, setIsLoadingOlderMessages] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [socketState, setSocketState] = useState<"idle" | "connected" | "disconnected">("idle");
  const [wsToken, setWsToken] = useState<string | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const shouldReconnectRef = useRef(false);

  const selectedFriend = useMemo(
    () => state.friends.find((friend) => friend.conversationId === state.selectedConversationId) ?? null,
    [state.friends, state.selectedConversationId],
  );

  const selectedServer = useMemo(
    () => state.servers.find((server) => server.id === state.selectedServerId) ?? null,
    [state.servers, state.selectedServerId],
  );

  async function refreshFriends(preferredConversationId?: string | null) {
    const friendData = await listFriends();

    setState((current) => {
      const availableConversationIds = friendData.friends
        .map((friend) => friend.conversationId)
        .filter((conversationId): conversationId is string => Boolean(conversationId));

      const nextConversationId =
        (preferredConversationId && availableConversationIds.includes(preferredConversationId)
          ? preferredConversationId
          : null) ??
        (current.selectedConversationId && availableConversationIds.includes(current.selectedConversationId)
          ? current.selectedConversationId
          : null) ??
        availableConversationIds[0] ??
        null;

      return {
        ...current,
        friends: friendData.friends,
        incomingRequests: friendData.incomingRequests,
        outgoingRequests: friendData.outgoingRequests,
        selectedConversationId: nextConversationId,
        messages: nextConversationId === current.selectedConversationId ? current.messages : [],
        nextMessageCursor: nextConversationId === current.selectedConversationId ? current.nextMessageCursor : null,
      };
    });
  }

  useEffect(() => {
    let cancelled = false;

    async function loadWorkspace() {
      let authResponse: Awaited<ReturnType<typeof getCurrentUser>>;

      try {
        authResponse = await getCurrentUser();
      } catch {
        if (!cancelled) {
          router.replace("/login");
        }

        return;
      }

      if (cancelled) {
        return;
      }

      setCurrentUser(authResponse.user);
      setWsToken(authResponse.wsToken ?? null);

      try {
        const [friendResult, serverResult] = await Promise.allSettled([listFriends(), listServers()]);

        if (cancelled) {
          return;
        }

        if (friendResult.status === "rejected") {
          throw friendResult.reason;
        }

        const friendData = friendResult.value;
        const serverData = serverResult.status === "fulfilled" ? serverResult.value : { servers: [] };

        const firstConversationId =
          friendData.friends.find((friend) => friend.conversationId)?.conversationId ?? null;
        const messageList = firstConversationId ? await listDirectMessages(firstConversationId) : null;

        if (cancelled) {
          return;
        }

        const firstServerId = serverData.servers[0]?.id ?? null;

        setState({
          friends: friendData.friends,
          incomingRequests: friendData.incomingRequests,
          outgoingRequests: friendData.outgoingRequests,
          selectedConversationId: firstConversationId,
          selectedServerId: firstServerId,
          messages: messageList?.messages ?? [],
          nextMessageCursor: messageList?.nextCursor ?? null,
          searchResults: [],
          servers: serverData.servers,
        });

        if (serverResult.status === "rejected") {
          setError(serverResult.reason instanceof Error ? serverResult.reason.message : "Failed to load servers.");
        }
      } catch {
        if (!cancelled) {
          setState((current) => ({
            ...current,
            friends: [],
            incomingRequests: [],
            outgoingRequests: [],
            selectedConversationId: null,
            selectedServerId: null,
            messages: [],
            nextMessageCursor: null,
            servers: [],
          }));
          setError("Signed in, but failed to load workspace data. Try refreshing the app.");
        }
      } finally {
        if (!cancelled) {
          setIsLoadingWorkspace(false);
        }
      }
    }

    void loadWorkspace();

    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    const selectedConversationId = state.selectedConversationId;

    if (!selectedConversationId) {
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
    wsUrl.searchParams.set("conversationId", selectedConversationId);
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
          const payload = JSON.parse(event.data) as { type?: string; data?: DirectChatMessage };

          if (payload.type === "direct-message.created" && payload.data) {
            const message = payload.data;

            setState((current) => {
              if (current.selectedConversationId !== message.conversationId) {
                return current;
              }

              if (current.messages.some((currentMessage) => currentMessage.id === message.id)) {
                return current;
              }

              return {
            ...current,
            messages: [...current.messages, message],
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
  }, [state.selectedConversationId, wsToken]);

  useEffect(() => {
    const selectedConversationId = state.selectedConversationId;

    if (!selectedConversationId) {
      return;
    }

    let cancelled = false;

    startTransition(async () => {
      try {
        const messageList = await listDirectMessages(selectedConversationId);

        if (cancelled) {
          return;
        }

        setState((current) => {
          if (current.selectedConversationId !== selectedConversationId) {
            return current;
          }

          return {
            ...current,
            messages: messageList.messages,
            nextMessageCursor: messageList.nextCursor,
          };
        });
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Failed to load messages.");
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [state.selectedConversationId]);

  function handleSelectConversation(conversationId: string) {
    setError(null);
    setActiveView("direct");
    setState((current) => ({
      ...current,
      selectedConversationId: conversationId,
      messages: [],
      nextMessageCursor: null,
    }));
  }

  function handleSelectServer(serverId: string) {
    setError(null);
    setActiveView("servers");
    setState((current) => ({
      ...current,
      selectedServerId: serverId,
    }));
  }

  async function handleLoadOlderMessages() {
    const conversationId = state.selectedConversationId;
    const before = state.nextMessageCursor;

    if (!conversationId || !before || isLoadingOlderMessages) {
      return;
    }

    setError(null);
    setIsLoadingOlderMessages(true);

    try {
      const messageList = await listDirectMessages(conversationId, { before });
      setState((current) => {
        if (current.selectedConversationId !== conversationId) {
          return current;
        }

        const existingMessageIds = new Set(current.messages.map((message) => message.id));
        const olderMessages = messageList.messages.filter((message) => !existingMessageIds.has(message.id));

        return {
          ...current,
          messages: [...olderMessages, ...current.messages],
          nextMessageCursor: messageList.nextCursor,
        };
      });
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load older messages.");
    } finally {
      setIsLoadingOlderMessages(false);
    }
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

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const query = searchForm.query.trim();

    if (!query) {
      setState((current) => ({ ...current, searchResults: [] }));
      return;
    }

    startTransition(async () => {
      try {
        const results = await searchUsers(query);
        setState((current) => ({
          ...current,
          searchResults: results.users,
        }));
      } catch (searchError) {
        setError(searchError instanceof Error ? searchError.message : "Failed to search users.");
      }
    });
  }

  function handleSendFriendRequest(userId: string) {
    setError(null);

    startTransition(async () => {
      try {
        const response = await sendFriendRequest(userId);
        await refreshFriends(response.conversationId ?? undefined);

        if (searchForm.query.trim()) {
          const results = await searchUsers(searchForm.query.trim());
          setState((current) => ({
            ...current,
            searchResults: results.users,
          }));
        }
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : "Failed to send friend request.");
      }
    });
  }

  function handleAcceptFriendRequest(requestId: string) {
    setError(null);

    startTransition(async () => {
      try {
        const response = await acceptFriendRequest(requestId);
        await refreshFriends(response.conversationId ?? undefined);
      } catch (acceptError) {
        setError(acceptError instanceof Error ? acceptError.message : "Failed to accept friend request.");
      }
    });
  }

  function handleSendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!state.selectedConversationId) {
      setError("Select a conversation before sending a message.");
      return;
    }

    const body = messageForm.body.trim();

    if (!body) {
      return;
    }

    startTransition(async () => {
      try {
        const response = await createDirectMessage(state.selectedConversationId!, { body });
        setMessageForm({ body: "" });
        setState((current) => {
          if (current.selectedConversationId !== response.message.conversationId) {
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
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Whispr</p>
            <p className="mt-1 truncate text-sm text-white/62">
              {currentUser ? `Signed in as ${currentUser.displayName} (@${currentUser.username})` : "Loading your workspace..."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {currentUser ? (
              <div className="border border-white/12 px-3 py-2 text-xs text-white/62">
                <span className="text-white">{currentUser.email}</span>
              </div>
            ) : null}
            <button
              type="button"
              onClick={handleLogout}
              disabled={isPending}
              className="border border-white/15 px-3 py-2 text-xs font-medium uppercase tracking-[0.16em] text-white transition hover:border-white hover:bg-white/6 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPending ? "Signing out..." : "Log out"}
            </button>
          </div>
        </div>
      </header>

      {isLoadingWorkspace ? (
        <main className="mx-auto grid w-full max-w-7xl gap-4 p-5 sm:p-8 lg:grid-cols-[320px_minmax(0,1fr)]">
          <div className="min-h-72 border border-white/12 bg-white/[0.03] p-5">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/45">Loading</p>
            <div className="mt-6 space-y-3">
              <div className="h-10 animate-pulse bg-white/10" />
              <div className="h-10 animate-pulse bg-white/10" />
              <div className="h-10 animate-pulse bg-white/10" />
            </div>
          </div>
          <div className="min-h-72 border border-white/12 bg-white/[0.03] p-5">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/45">Preparing chat</p>
            <div className="mt-8 h-32 animate-pulse bg-white/10" />
          </div>
        </main>
      ) : null}

      {!isLoadingWorkspace ? <div className="mx-auto grid w-full max-w-7xl gap-px border-x border-white/12 bg-white/12 lg:min-h-[calc(100vh-73px)] lg:grid-cols-[320px_280px_minmax(0,1fr)]">
        <aside className="bg-black p-4 sm:p-5">
          <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Find people</h2>
          <form onSubmit={handleSearch} className="mt-4 space-y-2">
            <input
              className="w-full border border-white/15 bg-black px-3 py-2 text-sm text-white outline-none transition focus:border-white"
              value={searchForm.query}
              onChange={(event) => setSearchForm({ query: event.target.value })}
              placeholder="Search by username"
            />
            <button
              type="submit"
              disabled={isPending}
              className="w-full border border-white bg-white px-3 py-2 text-xs font-medium uppercase tracking-[0.16em] text-black transition hover:bg-transparent hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPending ? "Searching..." : "Search users"}
            </button>
          </form>

          <div className="mt-5 space-y-2">
            {state.searchResults.length === 0 ? (
              <p className="text-sm text-white/45">Search for usernames to send a friend request.</p>
            ) : (
              state.searchResults.map((user) => (
                <div key={user.id} className="border border-white/12 p-3">
                  <p className="text-sm font-medium text-white">{user.displayName}</p>
                  <p className="mt-1 text-xs text-white/55">@{user.username}</p>
                  {user.relationship === "none" ? (
                    <button
                      type="button"
                      onClick={() => handleSendFriendRequest(user.id)}
                      className="mt-3 border border-white/15 px-3 py-2 text-xs font-medium uppercase tracking-[0.16em] text-white transition hover:border-white hover:bg-white/6"
                    >
                      Send request
                    </button>
                  ) : (
                    <p className="mt-3 text-xs uppercase tracking-[0.16em] text-white/45">
                      {user.relationship === "friends"
                        ? "Already friends"
                        : user.relationship === "incoming_pending"
                          ? "Sent you a request"
                          : "Request pending"}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="mt-8">
            <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Incoming requests</h3>
            <div className="mt-3 space-y-2">
              {state.incomingRequests.length === 0 ? (
                <p className="text-sm text-white/45">No incoming requests.</p>
              ) : (
                state.incomingRequests.map((request) => (
                  <div key={request.id} className="border border-white/12 p-3">
                    <p className="text-sm font-medium text-white">{request.user.displayName}</p>
                    <p className="mt-1 text-xs text-white/55">@{request.user.username}</p>
                    <button
                      type="button"
                      onClick={() => handleAcceptFriendRequest(request.id)}
                      className="mt-3 border border-white bg-white px-3 py-2 text-xs font-medium uppercase tracking-[0.16em] text-black transition hover:bg-transparent hover:text-white"
                    >
                      Accept
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>

        <aside className="bg-black p-4 sm:p-5">
          <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Workspace</h2>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setActiveView("direct")}
              className={`border px-3 py-2 text-xs font-medium uppercase tracking-[0.16em] transition ${
                activeView === "direct"
                  ? "border-white bg-white text-black"
                  : "border-white/15 text-white/62 hover:border-white hover:text-white"
              }`}
            >
              Direct
            </button>
            <button
              type="button"
              onClick={() => setActiveView("servers")}
              className={`border px-3 py-2 text-xs font-medium uppercase tracking-[0.16em] transition ${
                activeView === "servers"
                  ? "border-white bg-white text-black"
                  : "border-white/15 text-white/62 hover:border-white hover:text-white"
              }`}
            >
              Servers
            </button>
          </div>

          <h3 className="mt-6 text-xs font-medium uppercase tracking-[0.2em] text-white/55">Friends</h3>
          <div className="mt-4 space-y-1">
            {state.friends.length === 0 ? (
              <div className="border border-white/12 p-3">
                <p className="text-sm font-medium text-white">No friends yet</p>
                <p className="mt-1 text-sm leading-6 text-white/45">Search for a username and send a request to start a direct chat.</p>
              </div>
            ) : (
              state.friends.map((friend) => (
                <button
                  key={friend.id}
                  type="button"
                  disabled={!friend.conversationId}
                  onClick={() => friend.conversationId && handleSelectConversation(friend.conversationId)}
                  className={`w-full border px-3 py-3 text-left text-sm transition ${
                    friend.conversationId === state.selectedConversationId
                      ? "border-white bg-white text-black"
                      : "border-transparent text-white/72 hover:border-white/15 hover:bg-white/6 hover:text-white"
                  } ${!friend.conversationId ? "cursor-not-allowed opacity-50" : ""}`}
                >
                  <p className="font-medium">{friend.displayName}</p>
                  <p className="mt-1 text-xs opacity-75">@{friend.username}</p>
                </button>
              ))
            )}
          </div>

          <div className="mt-8">
            <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Servers</h3>
            <div className="mt-3 space-y-1">
              {state.servers.length === 0 ? (
                <div className="border border-white/12 p-3">
                  <p className="text-sm font-medium text-white">No servers yet</p>
                  <p className="mt-1 text-sm leading-6 text-white/45">Server creation and channel chat are planned next; this area is ready for that flow.</p>
                </div>
              ) : (
                state.servers.map((server) => (
                  <button
                    key={server.id}
                    type="button"
                    onClick={() => handleSelectServer(server.id)}
                    className={`w-full border px-3 py-3 text-left text-sm transition ${
                      server.id === state.selectedServerId && activeView === "servers"
                        ? "border-white bg-white text-black"
                        : "border-transparent text-white/72 hover:border-white/15 hover:bg-white/6 hover:text-white"
                    }`}
                  >
                    <p className="font-medium">{server.name}</p>
                    <p className="mt-1 text-xs opacity-75">{server.channels.length} channels</p>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="mt-8">
            <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Outgoing requests</h3>
            <div className="mt-3 space-y-2">
              {state.outgoingRequests.length === 0 ? (
                <p className="text-sm text-white/45">No pending outgoing requests.</p>
              ) : (
                state.outgoingRequests.map((request) => (
                  <div key={request.id} className="border border-white/12 p-3">
                    <p className="text-sm font-medium text-white">{request.user.displayName}</p>
                    <p className="mt-1 text-xs text-white/55">@{request.user.username}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>

        <section className="flex min-h-[60vh] flex-col bg-black p-5 sm:p-6">
          {activeView === "servers" ? (
            <>
              <div className="border-b border-white/12 pb-4">
                <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Servers</p>
                <h2 className="mt-3 text-3xl font-medium tracking-[-0.04em] text-white">
                  {selectedServer ? selectedServer.name : "No server selected"}
                </h2>
                <p className="mt-2 text-sm leading-6 text-white/62">
                  {selectedServer?.description ?? "Server navigation is ready. Full server creation, channel messaging, and invite flows are planned in the server phase."}
                </p>
              </div>

              <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
                <div className="min-h-80 border border-white/12 p-5">
                  {selectedServer ? (
                    <>
                      <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/45">Channels</p>
                      {selectedServer.channels.length === 0 ? (
                        <p className="mt-5 text-sm leading-6 text-white/45">This server does not have any channels yet.</p>
                      ) : (
                        <div className="mt-5 grid gap-2 sm:grid-cols-2">
                          {selectedServer.channels.map((channel) => (
                            <div key={channel.id} className="border border-white/12 p-3">
                              <p className="text-sm font-medium text-white">#{channel.name}</p>
                              <p className="mt-1 text-xs uppercase tracking-[0.16em] text-white/35">{channel.type}</p>
                              {channel.description ? <p className="mt-3 text-sm leading-6 text-white/45">{channel.description}</p> : null}
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <div>
                      <p className="text-lg font-medium text-white">No servers yet</p>
                      <p className="mt-2 text-sm leading-6 text-white/45">Once server creation is implemented, your servers and channels will appear here.</p>
                    </div>
                  )}
                </div>

                <div className="border border-white/12 p-5">
                  <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/45">Profile</p>
                  <p className="mt-4 text-lg font-medium text-white">{currentUser?.displayName ?? "User"}</p>
                  <p className="mt-1 text-sm text-white/55">@{currentUser?.username ?? "..."}</p>
                  <p className="mt-4 text-sm leading-6 text-white/45">Use this area to confirm your account identity while the profile/settings phase is still pending.</p>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="border-b border-white/12 pb-4">
                <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Direct chat</p>
                <h2 className="mt-3 text-3xl font-medium tracking-[-0.04em] text-white">
                  {selectedFriend ? selectedFriend.displayName : "Select a friend"}
                </h2>
                <p className="mt-2 text-sm leading-6 text-white/62">
                  {selectedFriend ? `Chatting with @${selectedFriend.username}` : "Accept or send a friend request to start chatting."}
                </p>
              </div>

              <div className="mt-6 flex-1 overflow-y-auto border border-white/12 p-5">
                {state.messages.length === 0 ? (
                  <div>
                    <p className="text-sm font-medium text-white">No messages yet</p>
                    <p className="mt-1 text-sm leading-6 text-white/45">
                      {selectedFriend ? "Send the first message in this conversation." : "Choose a friend from the sidebar to open a conversation."}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {state.nextMessageCursor ? (
                      <button
                        type="button"
                        onClick={handleLoadOlderMessages}
                        disabled={isLoadingOlderMessages}
                        className="w-full border border-white/12 px-3 py-2 text-xs font-medium uppercase tracking-[0.16em] text-white/55 transition hover:border-white/30 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isLoadingOlderMessages ? "Loading older messages..." : "Load older messages"}
                      </button>
                    ) : null}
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
                <span>{socketState === "connected" ? "Live updates connected" : "Live updates waiting for a selected chat"}</span>
              </div>

              <form onSubmit={handleSendMessage} className="mt-4 flex flex-col gap-3">
                <label className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Message</label>
                <textarea
                  className="min-h-[112px] w-full resize-none border border-white/15 bg-black px-4 py-3 text-sm leading-6 text-white outline-none transition focus:border-white"
                  value={messageForm.body}
                  onChange={(event) => setMessageForm({ body: event.target.value })}
                  placeholder={selectedFriend ? `Message @${selectedFriend.username}` : "Select a friend first"}
                  disabled={!state.selectedConversationId || isPending}
                />
                <button
                  type="submit"
                  disabled={!state.selectedConversationId || isPending}
                  className="self-end border border-white bg-white px-4 py-2 text-xs font-medium uppercase tracking-[0.16em] text-black transition hover:bg-transparent hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isPending ? "Sending..." : "Send"}
                </button>
              </form>
            </>
          )}

          {error ? <p className="mt-4 border border-white/12 p-3 text-sm text-white">{error}</p> : null}
        </section>
      </div> : null}
    </div>
  );
}

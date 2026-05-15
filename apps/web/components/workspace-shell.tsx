"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { getCurrentUser, logout } from "../lib/auth";
import {
  acceptFriendRequest,
  createDirectMessage,
  listDirectMessages,
  listFriends,
  searchUsers,
  sendFriendRequest,
  type DirectChatMessage,
  type FriendProfile,
  type FriendRequest,
  type UserSearchResult,
} from "../lib/workspace";
import { useRouter } from "next/navigation";
import { getWebSocketBaseUrl } from "../lib/api";

type WorkspaceState = {
  friends: FriendProfile[];
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
  selectedConversationId: string | null;
  messages: DirectChatMessage[];
  nextMessageCursor: string | null;
  searchResults: UserSearchResult[];
};

const initialState: WorkspaceState = {
  friends: [],
  incomingRequests: [],
  outgoingRequests: [],
  selectedConversationId: null,
  messages: [],
  nextMessageCursor: null,
  searchResults: [],
};

export function WorkspaceShell() {
  const router = useRouter();
  const [state, setState] = useState<WorkspaceState>(initialState);
  const [userName, setUserName] = useState<string | null>(null);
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
      try {
        const [authResponse, friendData] = await Promise.all([getCurrentUser(), listFriends()]);

        if (cancelled) {
          return;
        }

        const firstConversationId =
          friendData.friends.find((friend) => friend.conversationId)?.conversationId ?? null;
        const messageList = firstConversationId ? await listDirectMessages(firstConversationId) : null;

        if (cancelled) {
          return;
        }

        setUserName(authResponse.user.displayName);
        setWsToken(authResponse.wsToken ?? null);
        setState({
          friends: friendData.friends,
          incomingRequests: friendData.incomingRequests,
          outgoingRequests: friendData.outgoingRequests,
          selectedConversationId: firstConversationId,
          messages: messageList?.messages ?? [],
          nextMessageCursor: messageList?.nextCursor ?? null,
          searchResults: [],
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
    setState((current) => ({
      ...current,
      selectedConversationId: conversationId,
      messages: [],
      nextMessageCursor: null,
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

      <div className="mx-auto grid w-full max-w-7xl gap-px border-x border-white/12 bg-white/12 lg:min-h-[calc(100vh-73px)] lg:grid-cols-[320px_280px_minmax(0,1fr)]">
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
          <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Friends</h2>
          <div className="mt-4 space-y-1">
            {state.friends.length === 0 ? (
              <p className="text-sm text-white/45">Add a friend to start chatting.</p>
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
              <p className="text-sm text-white/45">No messages yet.</p>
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
            <span>
              {socketState === "connected" ? "Live updates connected" : "Reconnecting to live updates"}
            </span>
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

          {error ? <p className="mt-4 text-sm text-white">{error}</p> : null}
        </section>
      </div>
    </div>
  );
}

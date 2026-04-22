"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { getCurrentUser, logout } from "../lib/auth";
import {
  createChannel,
  createServer,
  listServers,
  type WorkspaceChannel,
  type WorkspaceServer,
} from "../lib/workspace";
import { useRouter } from "next/navigation";

type WorkspaceState = {
  servers: WorkspaceServer[];
  selectedServerId: string | null;
  selectedChannelId: string | null;
};

const initialState: WorkspaceState = {
  servers: [],
  selectedServerId: null,
  selectedChannelId: null,
};

export function WorkspaceShell() {
  const router = useRouter();
  const [state, setState] = useState<WorkspaceState>(initialState);
  const [userName, setUserName] = useState<string | null>(null);
  const [serverForm, setServerForm] = useState({ name: "", description: "" });
  const [channelForm, setChannelForm] = useState({ name: "", description: "" });
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;

    async function loadWorkspace() {
      try {
        const [{ user }, serverList] = await Promise.all([getCurrentUser(), listServers()]);

        if (cancelled) {
          return;
        }

        const servers = serverList.servers;
        const firstServer = servers[0] ?? null;
        const firstChannel = firstServer?.channels[0] ?? null;

        setUserName(user.displayName);
        setState({
          servers,
          selectedServerId: firstServer?.id ?? null,
          selectedChannelId: firstChannel?.id ?? null,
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

  function handleSelectServer(serverId: string) {
    const server = state.servers.find((item) => item.id === serverId) ?? null;
    const firstChannel = server?.channels[0] ?? null;

    setState((current) => ({
      ...current,
      selectedServerId: serverId,
      selectedChannelId: firstChannel?.id ?? null,
    }));
  }

  function handleSelectChannel(channelId: string) {
    setState((current) => ({
      ...current,
      selectedChannelId: channelId,
    }));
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
        }));
      } catch (creationError) {
        setError(creationError instanceof Error ? creationError.message : "Failed to create server.");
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

  return (
    <div className="flex min-h-screen flex-col bg-slate-950">
      <header className="border-b border-white/10 bg-slate-950/80 px-4 py-4 backdrop-blur sm:px-6">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-400">Whispr Workspace</p>
            <p className="mt-1 text-sm text-slate-400">Signed in as {userName ?? "..."}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={isPending}
            className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-200 transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending ? "Signing out..." : "Log out"}
          </button>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-7xl flex-1 gap-4 px-4 py-6 sm:px-6 lg:grid-cols-[240px_260px_1fr]">
        <aside className="rounded-3xl border border-white/10 bg-slate-950/70 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">Servers</h2>
          </div>
          <div className="mt-4 space-y-2">
            {state.servers.length === 0 ? (
              <p className="text-sm text-slate-500">No servers yet.</p>
            ) : (
              state.servers.map((server) => (
                <button
                  key={server.id}
                  type="button"
                  onClick={() => handleSelectServer(server.id)}
                  className={`w-full rounded-2xl border px-3 py-2 text-left text-sm font-medium transition ${
                    server.id === state.selectedServerId
                      ? "border-cyan-400/60 bg-cyan-950/40 text-cyan-100"
                      : "border-white/10 bg-white/5 text-slate-200 hover:bg-white/10"
                  }`}
                >
                  {server.name}
                </button>
              ))
            )}
          </div>

          <form onSubmit={handleCreateServer} className="mt-6 space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Create server</h3>
            <input
              className="w-full rounded-2xl border border-white/10 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-cyan-400/60"
              value={serverForm.name}
              onChange={(event) => setServerForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Server name"
              required
            />
            <input
              className="w-full rounded-2xl border border-white/10 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-cyan-400/60"
              value={serverForm.description}
              onChange={(event) =>
                setServerForm((current) => ({ ...current, description: event.target.value }))
              }
              placeholder="Description (optional)"
            />
            <button
              type="submit"
              disabled={isPending}
              className="w-full rounded-2xl bg-cyan-400 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPending ? "Working..." : "Add server"}
            </button>
          </form>
        </aside>

        <aside className="rounded-3xl border border-white/10 bg-slate-950/70 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">Channels</h2>
            <span className="text-xs text-slate-500">
              {selectedServer ? selectedServer.name : "No server"}
            </span>
          </div>
          <div className="mt-4 space-y-2">
            {selectedServer?.channels.length ? (
              selectedServer.channels.map((channel) => (
                <button
                  key={channel.id}
                  type="button"
                  onClick={() => handleSelectChannel(channel.id)}
                  className={`w-full rounded-2xl border px-3 py-2 text-left text-sm transition ${
                    channel.id === state.selectedChannelId
                      ? "border-cyan-400/60 bg-cyan-950/40 text-cyan-100"
                      : "border-white/10 bg-white/5 text-slate-200 hover:bg-white/10"
                  }`}
                >
                  # {channel.name}
                </button>
              ))
            ) : (
              <p className="text-sm text-slate-500">No channels yet.</p>
            )}
          </div>

          <form onSubmit={handleCreateChannel} className="mt-6 space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Create channel</h3>
            <input
              className="w-full rounded-2xl border border-white/10 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-cyan-400/60"
              value={channelForm.name}
              onChange={(event) => setChannelForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Channel name"
              required
            />
            <input
              className="w-full rounded-2xl border border-white/10 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-cyan-400/60"
              value={channelForm.description}
              onChange={(event) =>
                setChannelForm((current) => ({ ...current, description: event.target.value }))
              }
              placeholder="Description (optional)"
            />
            <button
              type="submit"
              disabled={isPending || !selectedServer}
              className="w-full rounded-2xl bg-cyan-400 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPending ? "Working..." : "Add channel"}
            </button>
          </form>
        </aside>

        <section className="rounded-3xl border border-white/10 bg-slate-950/70 p-6">
          <div className="flex flex-col gap-2 border-b border-white/10 pb-4">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">Channel</p>
            <h2 className="text-2xl font-semibold text-slate-100">
              {selectedChannel ? `# ${selectedChannel.name}` : "Select a channel"}
            </h2>
            <p className="text-sm text-slate-400">
              {selectedChannel?.description || "This is where messages will live next."}
            </p>
          </div>

          <div className="mt-6 rounded-2xl border border-dashed border-white/10 bg-slate-900/40 p-6">
            <p className="text-sm text-slate-400">
              Message timeline is coming next. This panel is ready for message list and composer UI.
            </p>
          </div>

          {error ? <p className="mt-4 text-sm text-rose-300">{error}</p> : null}
        </section>
      </div>
    </div>
  );
}

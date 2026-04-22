"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { getCurrentUser, getSessions, logout, type AuthUser } from "../lib/auth";

type SessionState = {
  user: AuthUser;
  sessionCount: number;
};

export function AuthSessionShell() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [state, setState] = useState<SessionState | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadSession() {
      try {
        const [{ user }, sessionData] = await Promise.all([getCurrentUser(), getSessions()]);

        if (cancelled) {
          return;
        }

        setState({
          user,
          sessionCount: sessionData.sessions.length,
        });
      } catch {
        if (!cancelled) {
          router.replace("/login");
        }
      }
    }

    void loadSession();

    return () => {
      cancelled = true;
    };
  }, [router]);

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

  if (!state) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="rounded-3xl border border-white/10 bg-slate-950/60 px-6 py-5 text-sm text-slate-300 backdrop-blur">
          Loading your Whispr session...
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 rounded-[2rem] border border-white/10 bg-slate-950/65 p-6 shadow-2xl shadow-slate-950/30 backdrop-blur sm:flex-row sm:items-start sm:justify-between sm:p-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-400">Authenticated</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
            Welcome, {state.user.displayName}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400 sm:text-base">
            Your API session is working. This page is the first protected frontend surface and the starting point for servers, channels, and chat UI.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={isPending}
          className="rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-medium text-slate-100 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Signing out..." : "Log out"}
        </button>
      </header>

      <section className="mt-6 grid gap-4 md:grid-cols-3">
        <article className="rounded-3xl border border-white/10 bg-slate-950/75 p-6">
          <p className="text-xs uppercase tracking-[0.14em] text-slate-500">Username</p>
          <p className="mt-3 text-lg font-semibold text-slate-100">@{state.user.username}</p>
        </article>
        <article className="rounded-3xl border border-white/10 bg-slate-950/75 p-6">
          <p className="text-xs uppercase tracking-[0.14em] text-slate-500">Email</p>
          <p className="mt-3 text-lg font-semibold text-slate-100">{state.user.email}</p>
        </article>
        <article className="rounded-3xl border border-white/10 bg-slate-950/75 p-6">
          <p className="text-xs uppercase tracking-[0.14em] text-slate-500">Active sessions</p>
          <p className="mt-3 text-lg font-semibold text-slate-100">{state.sessionCount}</p>
        </article>
      </section>

      <section className="mt-6 rounded-[2rem] border border-dashed border-cyan-400/30 bg-cyan-950/20 p-6 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-400">Next Build Step</p>
        <h2 className="mt-3 text-2xl font-semibold text-slate-50">Now build the actual product shell.</h2>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-300 sm:text-base">
          The foundation is ready for server lists, channel navigation, and message timelines. This page proves the browser can create, keep, and use an authenticated API session.
        </p>
        <div className="mt-6 flex flex-wrap gap-3 text-sm">
          <Link href="/" className="rounded-full border border-white/15 px-4 py-2 text-slate-200 hover:bg-white/5">
            Back to landing page
          </Link>
          <Link href="/register" className="rounded-full border border-white/15 px-4 py-2 text-slate-200 hover:bg-white/5">
            Create another account
          </Link>
        </div>
        {error ? <p className="mt-4 text-sm text-rose-300">{error}</p> : null}
      </section>
    </main>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { login, register } from "../lib/auth";

type AuthFormMode = "login" | "register";

type AuthFormProps = {
  mode: AuthFormMode;
};

const copy = {
  login: {
    eyebrow: "Welcome back",
    title: "Sign in to Whispr",
    description: "Pick up where you left off and move into your next server or channel.",
    action: "Sign in",
    alternateLabel: "Need an account?",
    alternateHref: "/register",
    alternateAction: "Create one",
  },
  register: {
    eyebrow: "Start your profile",
    title: "Create your Whispr account",
    description: "Set up your identity now so servers, channels, and messages can build on it next.",
    action: "Create account",
    alternateLabel: "Already have an account?",
    alternateHref: "/login",
    alternateAction: "Sign in",
  },
} as const;

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [formValues, setFormValues] = useState({
    username: "",
    displayName: "",
    email: "",
    password: "",
    emailOrUsername: "",
  });

  const content = copy[mode];

  function updateField(field: keyof typeof formValues, value: string) {
    setFormValues((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    startTransition(async () => {
      try {
        if (mode === "register") {
          await register({
            username: formValues.username,
            displayName: formValues.displayName,
            email: formValues.email,
            password: formValues.password,
          });
        } else {
          await login({
            emailOrUsername: formValues.emailOrUsername,
            password: formValues.password,
          });
        }

        router.push("/app");
        router.refresh();
      } catch (submissionError) {
        setError(submissionError instanceof Error ? submissionError.message : "Something went wrong.");
      }
    });
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_0.9fr]">
      <section className="flex items-center px-4 py-10 sm:px-6 lg:px-10">
        <div className="mx-auto w-full max-w-md rounded-[2rem] border border-white/10 bg-slate-950/65 p-6 shadow-2xl shadow-slate-950/40 backdrop-blur sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-400">{content.eyebrow}</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
            {content.title}
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-400">{content.description}</p>

          <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
            {mode === "register" ? (
              <>
                <label className="block">
                  <span className="mb-2 block text-sm text-slate-300">Username</span>
                  <input
                    className="w-full rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-cyan-400/60"
                    value={formValues.username}
                    onChange={(event) => updateField("username", event.target.value)}
                    placeholder="gourish"
                    autoComplete="username"
                    required
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm text-slate-300">Display name</span>
                  <input
                    className="w-full rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-cyan-400/60"
                    value={formValues.displayName}
                    onChange={(event) => updateField("displayName", event.target.value)}
                    placeholder="Gourish"
                    autoComplete="name"
                    required
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm text-slate-300">Email</span>
                  <input
                    className="w-full rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-cyan-400/60"
                    type="email"
                    value={formValues.email}
                    onChange={(event) => updateField("email", event.target.value)}
                    placeholder="gourish@example.com"
                    autoComplete="email"
                    required
                  />
                </label>
              </>
            ) : (
              <label className="block">
                <span className="mb-2 block text-sm text-slate-300">Email or username</span>
                <input
                  className="w-full rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-cyan-400/60"
                  value={formValues.emailOrUsername}
                  onChange={(event) => updateField("emailOrUsername", event.target.value)}
                  placeholder="gourish@example.com"
                  autoComplete="username"
                  required
                />
              </label>
            )}

            <label className="block">
              <span className="mb-2 block text-sm text-slate-300">Password</span>
              <input
                className="w-full rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-cyan-400/60"
                type="password"
                value={formValues.password}
                onChange={(event) => updateField("password", event.target.value)}
                placeholder="••••••••"
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                required
              />
            </label>

            {error ? (
              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={isPending}
              className="w-full rounded-2xl bg-cyan-400 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPending ? "Working..." : content.action}
            </button>
          </form>

          <p className="mt-6 text-sm text-slate-400">
            {content.alternateLabel}{" "}
            <Link className="font-medium text-cyan-300 hover:text-cyan-200" href={content.alternateHref}>
              {content.alternateAction}
            </Link>
          </p>
        </div>
      </section>

      <aside className="hidden border-l border-white/10 bg-slate-950/40 px-10 py-10 lg:flex lg:flex-col lg:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-400">Whispr</p>
          <h2 className="mt-4 max-w-xs text-4xl leading-tight font-semibold text-slate-50">
            A web-first communication platform with a real backend foundation.
          </h2>
          <p className="mt-4 max-w-md text-base leading-7 text-slate-400">
            The UI is catching up with the backend so authentication, servers, and channels can be tested through the product instead of only through API calls.
          </p>
        </div>

        <div className="grid gap-3 text-sm text-slate-300">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">Auth backed by Bun + Hono + Drizzle</div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">Session cookies shared with the API</div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">Ready for servers, channels, and real-time messaging next</div>
        </div>
      </aside>
    </div>
  );
}

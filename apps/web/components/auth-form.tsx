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
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_360px]">
      <section className="flex items-center px-5 py-10 sm:px-8">
        <div className="mx-auto w-full max-w-md border border-white/12 bg-black p-6 sm:p-8">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">{content.eyebrow}</p>
          <h1 className="mt-4 text-3xl font-medium tracking-[-0.04em] text-white sm:text-4xl">
            {content.title}
          </h1>
          <p className="mt-3 text-sm leading-6 text-white/62">{content.description}</p>

          <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
            {mode === "register" ? (
              <>
                <label className="block">
                  <span className="mb-2 block text-sm text-white/78">Username</span>
                  <input
                    className="w-full border border-white/15 bg-black px-4 py-3 text-sm text-white outline-none transition focus:border-white"
                    value={formValues.username}
                    onChange={(event) => updateField("username", event.target.value)}
                    placeholder="gourish"
                    autoComplete="username"
                    required
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm text-white/78">Display name</span>
                  <input
                    className="w-full border border-white/15 bg-black px-4 py-3 text-sm text-white outline-none transition focus:border-white"
                    value={formValues.displayName}
                    onChange={(event) => updateField("displayName", event.target.value)}
                    placeholder="Gourish"
                    autoComplete="name"
                    required
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm text-white/78">Email</span>
                  <input
                    className="w-full border border-white/15 bg-black px-4 py-3 text-sm text-white outline-none transition focus:border-white"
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
                <span className="mb-2 block text-sm text-white/78">Email or username</span>
                <input
                  className="w-full border border-white/15 bg-black px-4 py-3 text-sm text-white outline-none transition focus:border-white"
                  value={formValues.emailOrUsername}
                  onChange={(event) => updateField("emailOrUsername", event.target.value)}
                  placeholder="gourish@example.com"
                  autoComplete="username"
                  required
                />
              </label>
            )}

            <label className="block">
              <span className="mb-2 block text-sm text-white/78">Password</span>
              <input
                className="w-full border border-white/15 bg-black px-4 py-3 text-sm text-white outline-none transition focus:border-white"
                type="password"
                value={formValues.password}
                onChange={(event) => updateField("password", event.target.value)}
                placeholder="••••••••"
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                required
              />
            </label>

            {error ? (
              <div className="border border-white/20 bg-white/6 px-4 py-3 text-sm text-white">
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={isPending}
              className="w-full border border-white bg-white px-4 py-3 text-sm font-medium text-black transition hover:bg-transparent hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPending ? "Working..." : content.action}
            </button>
          </form>

          <p className="mt-6 text-sm text-white/62">
            {content.alternateLabel}{" "}
            <Link className="font-medium text-white underline underline-offset-4" href={content.alternateHref}>
              {content.alternateAction}
            </Link>
          </p>
        </div>
      </section>

      <aside className="hidden border-l border-white/12 px-8 py-10 lg:flex lg:flex-col lg:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Whispr</p>
          <h2 className="mt-4 max-w-xs text-4xl leading-tight font-medium tracking-[-0.04em] text-white">
            A web-first communication platform with a real backend foundation.
          </h2>
          <p className="mt-4 max-w-md text-base leading-7 text-white/62">
            The UI is catching up with the backend so authentication, servers, and channels can be tested through the product instead of only through API calls.
          </p>
        </div>

        <div className="grid gap-px border border-white/12 bg-white/12 text-sm text-white/72">
          <div className="bg-black p-4">Auth backed by Bun, Hono, and Drizzle</div>
          <div className="bg-black p-4">Session cookies shared with the API</div>
          <div className="bg-black p-4">Ready for servers, channels, and real-time messaging</div>
        </div>
      </aside>
    </div>
  );
}

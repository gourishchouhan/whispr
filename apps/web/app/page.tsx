import Link from "next/link";
import { getDatabasePackageName } from "@whispr/db";

const sections = [
  {
    title: "Web",
    description: "Next.js app for the product UI and marketing site.",
  },
  {
    title: "API",
    description: "Bun backend for auth, chat, and app-specific server logic.",
  },
  {
    title: "Database",
    description: "Shared package so web and future mobile clients can depend on one data layer.",
  },
];

export default function HomePage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-18">
      <section className="rounded-3xl border border-slate-400/20 bg-slate-950/60 p-6 shadow-2xl shadow-slate-950/30 backdrop-blur sm:p-8">
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-cyan-400">
          Whispr Monorepo
        </p>
        <h1 className="max-w-[12ch] text-5xl leading-none font-semibold tracking-tight text-slate-100 sm:text-7xl">
          One workspace for the web app, backend, and shared database code.
        </h1>
        <p className="mt-5 max-w-3xl text-base leading-7 text-slate-400 sm:text-lg sm:leading-8">
          The repository is structured for the current web build while keeping the data layer ready
          for a future mobile client.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/register"
            className="rounded-full bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300"
          >
            Create account
          </Link>
          <Link
            href="/login"
            className="rounded-full border border-white/15 px-5 py-3 text-sm font-medium text-slate-100 transition hover:bg-white/5"
          >
            Sign in
          </Link>
          <Link
            href="/app"
            className="rounded-full border border-cyan-400/30 bg-cyan-950/40 px-5 py-3 text-sm font-medium text-cyan-200 transition hover:bg-cyan-950/60"
          >
            Open app shell
          </Link>
        </div>
        <div className="mt-6 inline-flex rounded-full border border-cyan-400/30 bg-cyan-950/50 px-4 py-2 text-sm text-cyan-300">
          Shared package: {getDatabasePackageName()}
        </div>
      </section>

      <section className="mt-6 grid gap-4 md:grid-cols-3">
        {sections.map((section) => (
          <article
            key={section.title}
            className="rounded-3xl border border-slate-400/20 bg-slate-950/80 p-6"
          >
            <h2 className="mb-3 text-lg font-semibold text-slate-100">{section.title}</h2>
            <p className="text-sm leading-6 text-slate-400">{section.description}</p>
          </article>
        ))}
      </section>

      <section className="mt-6 rounded-[2rem] border border-dashed border-white/10 bg-slate-950/45 p-6 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-400">What works now</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <h2 className="text-xl font-semibold text-slate-100">Frontend auth flow</h2>
            <p className="mt-3 text-sm leading-6 text-slate-400">
              Register and login screens are now connected to the backend auth routes. Sessions are stored in http-only cookies and used by the protected app page.
            </p>
          </div>
          <div>
            <h2 className="text-xl font-semibold text-slate-100">Ready for product UI</h2>
            <p className="mt-3 text-sm leading-6 text-slate-400">
              The next implementation step is the actual workspace shell: server list, channel list, and the first message timeline screen.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}

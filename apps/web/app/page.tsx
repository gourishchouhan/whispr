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
    <main className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
      <section className="border border-white/12 bg-black p-6 sm:p-8">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">Whispr</p>
        <h1 className="mt-4 max-w-[13ch] text-4xl leading-tight font-medium tracking-[-0.04em] text-white sm:text-6xl">
          One workspace for the web app, backend, and shared database code.
        </h1>
        <p className="mt-5 max-w-3xl text-base leading-7 text-white/68">
          The repository is structured for the current web build while keeping the data layer ready
          for a future mobile client.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/register"
            className="border border-white bg-white px-4 py-2 text-sm font-medium text-black transition hover:bg-transparent hover:text-white"
          >
            Create account
          </Link>
          <Link
            href="/login"
            className="border border-white/18 px-4 py-2 text-sm font-medium text-white transition hover:border-white hover:bg-white/6"
          >
            Sign in
          </Link>
          <Link
            href="/app"
            className="border border-white/18 px-4 py-2 text-sm font-medium text-white/78 transition hover:border-white hover:bg-white/6 hover:text-white"
          >
            Open app shell
          </Link>
        </div>
        <div className="mt-8 inline-flex border border-white/12 px-4 py-2 text-sm text-white/62">
          Shared package: {getDatabasePackageName()}
        </div>
      </section>

      <section className="mt-6 grid gap-px border border-white/12 bg-white/12 md:grid-cols-3">
        {sections.map((section) => (
          <article
            key={section.title}
            className="bg-black p-6"
          >
            <h2 className="text-lg font-medium text-white">{section.title}</h2>
            <p className="mt-3 text-sm leading-6 text-white/62">{section.description}</p>
          </article>
        ))}
      </section>

      <section className="mt-6 border border-white/12 bg-black p-6 sm:p-8">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/55">What works now</p>
        <div className="mt-5 grid gap-6 md:grid-cols-2">
          <div>
            <h2 className="text-xl font-medium text-white">Frontend auth flow</h2>
            <p className="mt-3 text-sm leading-6 text-white/62">
              Register and login screens are now connected to the backend auth routes. Sessions are stored in http-only cookies and used by the protected app page.
            </p>
          </div>
          <div>
            <h2 className="text-xl font-medium text-white">Ready for product UI</h2>
            <p className="mt-3 text-sm leading-6 text-white/62">
              The next implementation step is the actual workspace shell: server list, channel list, and the first message timeline screen.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}

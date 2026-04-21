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
    </main>
  );
}

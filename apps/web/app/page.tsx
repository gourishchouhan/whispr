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
    <main className="page-shell">
      <section className="hero">
        <p className="eyebrow">Whispr Monorepo</p>
        <h1>One workspace for the web app, backend, and shared database code.</h1>
        <p className="lede">
          The repository is structured for the current web build while keeping the data layer ready
          for a future mobile client.
        </p>
        <div className="badge">Shared package: {getDatabasePackageName()}</div>
      </section>

      <section className="grid">
        {sections.map((section) => (
          <article key={section.title} className="card">
            <h2>{section.title}</h2>
            <p>{section.description}</p>
          </article>
        ))}
      </section>
    </main>
  );
}

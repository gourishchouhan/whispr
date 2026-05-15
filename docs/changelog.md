# Changelog

## Initial Monorepo Setup

Date: 2026-04-18

### What was set up

- Created a Bun workspace monorepo at the repository root.
- Added root `package.json` workspace configuration for `apps/*` and `packages/*`.
- Added shared TypeScript configuration in `tsconfig.base.json`.
- Added `.gitignore` for workspace dependencies, build output, and local environment files.
- Installed dependencies with Bun and generated `bun.lock`.

### App structure

```text
apps/
  web/     Next.js frontend
  api/     Bun backend with Hono
packages/
  db/      Shared database package
docs/
  changelog.md
```

### Web app

- Set up `apps/web` with Next.js App Router.
- Added `Tailwind CSS` to the web app styling stack.
- Added a starter homepage that explains the monorepo layout.
- Added base styling for the landing page.
- Added scripts for development, build, and typechecking.

### Backend

- Set up `apps/api` as the backend service running on Bun.
- Added Hono as the HTTP framework.
- Added starter routes:
  - `GET /`
  - `GET /health`
- Added scripts for development, build, start, and typechecking.

### Database package

- Set up `packages/db` as the shared database layer.
- This package is intended to be reused by:
  - the web app
  - the backend
  - a future mobile app
- Database choice: `Drizzle`

### Verification completed

- Ran `bun install`
- Ran `bun run typecheck`
- Ran `bun run build`

## Database Setup

Date: 2026-04-18

### What was added

- Configured `packages/db` to use `Drizzle ORM` with `PostgreSQL`.
- Added `drizzle-kit` for schema generation, migrations, and local database tooling.
- Added a reusable Drizzle PostgreSQL client setup.
- Added initial schema files for:
  - users
  - sessions
  - servers
  - server members
  - channels
  - messages

### Database commands

```bash
bun --filter @whispr/db db:generate
bun --filter @whispr/db db:migrate
bun --filter @whispr/db db:studio
```

### Environment

- `DATABASE_URL` is required for Drizzle commands and runtime database connections.
- Added `.env.example` files at the root, `apps/api`, and `packages/db`.

## Working Workflow

### Current product direction

- Focus now on the web app and backend.
- Keep the database layer separated so mobile can be added later without restructuring the repo.
- Build shared backend and database foundations before adding the mobile client.

### Workspace workflow

1. Build frontend features inside `apps/web`.
2. Build backend routes and business logic inside `apps/api`.
3. Keep schema, queries, and database access logic inside `packages/db`.
4. Share database code across apps through the workspace package `@whispr/db`.
5. Add mobile later as a separate app workspace without moving the database layer.

### Planned database workflow with Drizzle

1. Add Drizzle setup inside `packages/db`.
2. Keep schema definitions in the database package.
3. Keep migrations owned by the database package.
4. Import database utilities into `apps/api` for server-side usage.
5. Reuse shared types and data access helpers across future apps where appropriate.

### Development commands

```bash
bun run dev
bun run dev:web
bun run dev:api
bun run build
bun run typecheck
```

### Notes

- `apps/web` is the current frontend priority.
- `apps/api` is the current backend priority.
- `packages/db` will use Drizzle as the ORM layer.
- The repo is structured to scale into web + backend + mobile without redoing the base layout.


# It's not updated
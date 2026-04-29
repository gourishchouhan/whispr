# Whisprhttps://github.com/gourishchouhan/whispr/blob/main/README.md

Bun monorepo for the Whispr app.

## Structure

- `apps/web`: Next.js frontend for the web app
- `apps/api`: Bun backend for app-specific server logic
- `packages/db`: shared database package for web, backend, and future mobile apps

## Commands

```bash
bun install
bun run dev
```

Useful workspace commands:

```bash
bun run dev:web
bun run dev:api
bun run build
bun run typecheck
```

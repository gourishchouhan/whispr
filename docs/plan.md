# Whispr Plan

## Product Direction

Whispr is being built as a real-time communication platform in the same general.

Current goal:

- build the web app first
- build the backend at the same time
- keep the database layer shared and reusable
- leave room for a future mobile app without changing the repo structure

The first version should focus on a strong core product instead of trying to launch every communication feature at once.

## What We Are Building Now

The current build should focus on the core collaboration experience:

- authentication and user accounts
- servers or workspaces
- channels inside a server
- text messaging
- member management
- basic real-time updates

This gives us a usable foundation before moving into heavier real-time features like voice and video.

## Monorepo Structure

```text
apps/
  web/     Next.js frontend
  api/     Bun backend
packages/
  db/      Shared Drizzle database package
docs/      Planning and project docs
```

## Confirmed Tech Stack

### Core stack

- package manager: `bun`
- monorepo: Bun workspaces
- frontend: `Next.js` + `Tailwind CSS`
- backend: `Bun` + `Hono`
- database layer: `Drizzle`
- language: `TypeScript`

### External services and real-time infrastructure

- `WebSocket` for live events and message updates
- `WebRTC` for future voice and video communication
- `Redis` for caching, transient state, and scaling real-time flows

### Notes on external services

- WebSocket should be part of the early real-time messaging plan.
- WebRTC should be introduced after text chat is stable.
- Redis should be added when we need shared cache, presence state, rate limiting support, or multi-instance coordination.
- Other supporting services can be added later as the platform design becomes clearer.

## Implementation Plan

### Phase 1: Foundation

Goal: make the repo ready for product work.

- finalize workspace structure
- add Drizzle setup in `packages/db`
- define environment variable strategy
- define backend module structure in `apps/api`
- define shared types and validation approach
- establish local development workflow

Status:

- monorepo workspace setup completed
- Drizzle PostgreSQL setup in `packages/db` completed

### Phase 2: Data Model

Goal: define the first version of the core application data.

Initial entities:

- users
- sessions
- servers
- server members
- channels
- messages

Current schema direction:

- `users`
- `sessions`
- `servers`
- `server_members`
- `channels`
- `messages`

Supporting decisions:

- choose how server ownership and roles work
- define channel types now with room for future voice/video channels
- define message editing and deletion rules early

### Phase 3: Authentication

Goal: users can create accounts and sign in securely.

- user registration
- login
- session handling
- protected routes
- basic account profile data

This should be complete before deeper collaborative features are built.

### Phase 4: Server and Channel Management

Goal: create the collaboration structure.

- create a server
- invite or add members later
- create channels
- list servers and channels in the web app
- add permission checks on the backend

### Phase 5: Messaging

Goal: make text chat usable.

- create messages
- list channel messages
- support message ordering and pagination
- support optimistic UI where it helps
- prepare for edits and deletes

Direct chat foundation checklist:

- cursor-based message pagination for direct chats
- conversation list metadata with last message preview and timestamp
- delivery states: sending, sent, failed
- edit and soft-delete message lifecycle
- unread message tracking per conversation
- read receipts after unread tracking is stable

At this phase the app should already feel like an early Whispr product.

### Phase 6: Real-Time Messaging

Goal: move from refresh-based chat to live chat.

- add WebSocket connection management
- push new messages to active clients
- add presence basics later if needed
- use Redis when real-time state needs to be shared across instances

### Phase 7: Platform Hardening

Goal: make the system more production-ready.

- validation and error handling
- logging and monitoring hooks
- rate limiting strategy
- caching strategy with Redis where useful
- permission edge cases
- performance cleanup

### Phase 7.5: Message Privacy and E2EE Planning

Goal: make message privacy an explicit product and architecture decision before production hardening goes too far.

Current message storage:

- message bodies are stored as plain text strings in PostgreSQL
- backend access checks ensure users can only fetch conversations they belong to
- anyone with direct database access can still read message bodies
- this is acceptable for the early foundation, but it is not private from the server/database owner

Near-term production security baseline:

- require HTTPS everywhere
- use secure cookies in production
- keep strict CORS and `FRONTEND_ORIGIN` settings
- limit production database access
- use managed Postgres with encrypted disks/backups
- protect logs from accidentally storing message bodies

Future app-level encryption option:

- encrypt message bodies in the API before saving them
- decrypt message bodies in the API before returning them
- database stores ciphertext instead of readable text
- server still owns the key, so the server can still read messages
- this protects against casual database leaks, but not a compromised API server

Future end-to-end encryption option:

- encrypt messages in the client before sending them to the API
- store only ciphertext on the server
- API handles routing, storage, auth, and websocket delivery without reading message contents
- users/devices manage encryption keys
- plan carefully for multiple devices, password resets, account recovery, message history, and lost keys

Decision for now:

- do not implement E2EE yet
- first stabilize direct messaging, auth, deployment, and websocket reliability
- revisit E2EE once direct chat is a stable product milestone
- treat E2EE as a dedicated design phase, not a small patch

### Phase 8: Voice and Video

Goal: add richer communication after text chat is solid.

- add voice/video channel planning
- use WebRTC for peer/media communication
- plan signaling through the backend
- evaluate TURN/STUN requirements when this phase starts

This should come after the text and real-time messaging layers are dependable.

## Working Workflow

### Product workflow

1. Build only the current essential product scope first.
2. Keep the backend and database cleanly separated from the frontend.
3. Add real-time infrastructure only when the base data model and messaging flow are stable.
4. Introduce more complex services like Redis and WebRTC when the product reaches those needs.

### Code workflow

1. `apps/web` owns frontend screens, layouts, and client interactions.
2. `apps/api` owns routes, auth, business logic, and real-time server behavior.
3. `packages/db` owns Drizzle schema, migrations, and database access helpers.
4. Shared logic should stay minimal and intentional.
5. Future mobile support should plug into the same backend and shared database package.

### Build workflow

```bash
bun install
bun run dev
bun run build
bun run typecheck
```

## Current Build Priorities

The order of work should be:

1. Drizzle setup in `packages/db`
2. core schema design
3. auth foundation
4. server and channel APIs
5. text messaging
6. WebSocket-based real-time updates
7. Redis where it provides clear value
8. WebRTC features later

## Guiding Principles

- ship the smallest solid version first
- design for future mobile support without overbuilding now
- keep the shared database layer reusable
- avoid adding infrastructure before the product actually needs it
- treat text chat as the first complete product milestone

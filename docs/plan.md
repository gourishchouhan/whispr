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

## Implementation Roadmap

The build order should prioritize usable product features first, while keeping a minimum security baseline on every feature. Full production scaling should come after the core product shape is stable.

### Phase 0: Completed Foundation

Goal: keep track of the foundation already in place.

Completed:

- Bun workspace monorepo
- Next.js web app in `apps/web`
- Bun + Hono API in `apps/api`
- shared Drizzle database package in `packages/db`
- users, sessions, servers, members, channels, messages, friendships, direct conversations, and direct messages schema
- cookie-based auth foundation
- direct messaging foundation
- initial WebSocket live updates for direct messages

### Phase 1: Product UX Baseline

Goal: make the current app feel coherent before adding many new systems.

Status: implemented.

Features:

- polish authenticated workspace layout
- improve empty states for no friends, no messages, and no servers
- add loading states and failed request states
- add clear navigation between direct messages and servers
- improve mobile layout for the workspace
- add consistent form validation messages
- add basic account profile display

Security baseline:

- keep all private screens behind session checks
- avoid storing auth tokens in browser storage
- keep user-generated text rendered as plain text

### Phase 2: Direct Messaging Completion

Goal: make one-to-one chat feel complete and reliable.

Features:

- direct conversation list sorted by latest activity
- last message preview and timestamp in the friend/conversation list
- cursor-based pagination for older direct messages
- optimistic send state: sending, sent, failed
- retry failed message send
- message edit
- soft-delete own message
- unread counts per conversation
- mark conversation as read when opened
- read receipts after unread tracking is stable
- better reconnect status in the UI

Security baseline:

- verify conversation membership for every direct chat read/write
- validate message body length and type on the API
- rate-limit direct message creation
- do not broadcast message events to users outside the conversation

### Phase 3: Friends and Social Graph

Goal: make user discovery and friend management usable.

Features:

- improved user search results
- friend request cancel
- friend request decline
- remove friend
- blocked users list
- block/unblock user
- hide blocked users from search and messaging flows
- prevent messages between blocked users
- show friend request notification badges

Security baseline:

- prevent duplicate or conflicting friendship records
- enforce block checks in friend request and direct message routes
- rate-limit search and friend request creation

### Phase 4: Server and Channel Product

Goal: make server-based group chat usable from the frontend.

Features:

- server list in workspace sidebar
- create server flow
- server detail/header panel
- create text channel flow
- channel list in server view
- channel message list in the web app
- send channel messages from the web app
- realtime channel message updates
- channel message pagination
- message edit/delete for channel messages
- unread badges for channels
- remember last selected server/channel

Security baseline:

- verify server membership for every server/channel read/write
- verify channel belongs to the requested server
- only server owners or permitted members can create channels
- rate-limit channel message creation

### Phase 5: Server Invites and Member Management

Goal: make servers shareable and manageable.

Features:

- invite links or invite codes
- accept invite flow
- list server members
- leave server
- remove member
- transfer ownership or prevent owner from leaving without transfer
- basic roles: owner, admin, member
- role-based channel creation permissions
- role-based member removal permissions

Security baseline:

- invite codes must be random, unguessable, and revocable
- validate invite expiry and usage limits if configured
- enforce role checks on every privileged route
- prevent removing or demoting the only owner

### Phase 6: Realtime Experience Layer

Goal: move from only message delivery to a live collaborative feel.

Features:

- typing indicators for direct chats
- typing indicators for channels
- online/offline presence
- last seen timestamp
- websocket heartbeat and reconnect backoff
- websocket event types documented in one place
- client-side event deduplication
- notification badges from realtime events

Security baseline:

- validate WebSocket origin against `FRONTEND_ORIGIN`
- stop using long-lived query string WebSocket tokens
- make temporary WebSocket tokens short-lived and single-use if tokens remain
- add WebSocket connection limits per user/IP
- drop oversized or unknown socket messages

### Phase 7: Notifications and User Settings

Goal: add retention and personalization features.

Features:

- profile editing: display name, username rules, avatar later
- password change
- active sessions list with revoke session
- notification preferences
- mute conversation
- mute channel/server
- desktop/browser notification permission flow
- in-app notification center

Security baseline:

- require current password for password change
- validate avatar uploads if added
- avoid exposing email/session details to other users
- revoke sessions immediately on user request

### Phase 8: Search, History, and Moderation

Goal: make the app useful after message volume grows.

Features:

- search direct messages
- search channel messages
- server/channel member search
- message reporting
- basic moderation queue
- admin delete message
- audit log for server moderation actions

Security baseline:

- search results must respect membership and block rules
- moderation actions require explicit role checks
- audit logs should avoid storing sensitive message body content unless necessary

### Phase 9: Media and Attachments

Goal: add files only after text chat and permissions are stable.

Features:

- image upload
- file attachment upload
- attachment preview in chat
- file size limits
- allowed file type rules
- attachment deletion with message deletion
- storage provider integration

Security baseline:

- never trust client-provided MIME type alone
- scan or restrict risky file types
- store files outside the app server filesystem
- use signed upload/download URLs
- enforce per-user and per-server storage limits

### Phase 10: Voice and Video Planning

Goal: design voice/video after text chat is dependable.

Features:

- voice channel data model
- WebRTC signaling through the API/WebSocket layer
- join/leave voice channel flow
- participant list
- mute/deafen controls
- evaluate STUN/TURN provider
- decide whether screen sharing belongs in v1 or later

Security baseline:

- require membership before signaling
- avoid leaking private IP details beyond normal WebRTC behavior where possible
- use TURN for reliable production connectivity

## Production Readiness Roadmap

Production work should begin once Phases 1-6 are stable enough that the app feels like a real chat product. Some security fixes should happen earlier when they are small and high-impact.

### Production Phase A: Immediate Security Fixes

Goal: remove avoidable risks before the feature set grows.

- update vulnerable dependencies and stop relying on broad `latest` versions
- add WebSocket origin validation
- shorten and consume WebSocket tokens, or move WebSocket auth to session cookies
- add basic rate limits to auth, friend requests, messaging, and WebSocket connections
- add request body size limits
- add safer WebSocket broadcast handling and dead socket cleanup

### Production Phase B: Reliability and Scaling

Goal: make the app work beyond one local server process.

- move realtime pub/sub from in-memory maps to Redis or a managed realtime layer
- store presence in Redis with expiry
- support multiple API instances
- add database indexes for message pagination, conversations, memberships, and friendship lookups
- add background jobs where needed
- add graceful shutdown for WebSocket connections

### Production Phase C: Observability

Goal: know what is happening in production.

- structured API logs
- request IDs
- WebSocket connect/disconnect metrics
- message send and delivery metrics
- error tracking
- auth failure monitoring
- health and readiness endpoints

### Production Phase D: Testing and CI

Goal: stop regressions before deployment.

- unit tests for auth helpers and validation
- API integration tests for auth, friends, direct messages, and server permissions
- WebSocket authorization tests
- permission regression tests for blocked users and server roles
- frontend smoke tests for login and messaging
- CI pipeline for typecheck, tests, build, and dependency audit

### Production Phase E: Deployment and Operations

Goal: make releases predictable.

- production environment variable validation
- migration workflow in CI/CD
- managed PostgreSQL backups
- secret management
- staging environment
- rollback plan
- HTTPS-only deployment
- secure cookie settings
- database access restrictions

### Production Phase F: Security Review

Goal: launch with a deliberate security posture.

- threat model auth, messaging, WebSocket, invites, uploads, and moderation
- review CSRF posture for cookie-authenticated mutations
- add security headers and CSP
- check logs for sensitive data leakage
- verify all private APIs enforce authorization
- run dependency audit before release
- perform manual abuse testing for spam, reconnect storms, oversized payloads, and unauthorized subscriptions

### Message Privacy and E2EE Planning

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

1. Product UX baseline
2. Direct messaging completion
3. Friends and social graph completion
4. Server and channel frontend product
5. Server invites and member management
6. Realtime experience layer
7. Notifications and user settings
8. Search, history, and moderation
9. Media and attachments
10. Production readiness phases
11. Voice and video planning

## Guiding Principles

- ship the smallest solid version first
- design for future mobile support without overbuilding now
- keep the shared database layer reusable
- avoid adding infrastructure before the product actually needs it
- treat text chat as the first complete product milestone

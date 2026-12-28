# System Architecture — AI Workspace Pro

**Version:** 1.0.0  
**Status:** Approved for implementation (pending stakeholder confirmation)  
**Audience:** Engineering, DevOps, Security, Product

---

## 1. Vision & Constraints

AI Workspace Pro is a multi-tenant SaaS platform where organizations operate inside **Workspaces**. Each workspace isolates members, documents, AI conversations, projects, and billing usage.

### Non-negotiables

| Constraint | Decision |
|------------|----------|
| Multi-tenancy | Workspace-scoped data isolation (row-level + middleware) |
| Scale | Horizontal API + workers; Redis for cache/sessions/queues |
| Security | Zero-trust edges: JWT short-lived, refresh rotation, RBAC, audit logs |
| AI cost control | Per-workspace quotas + BullMQ job budgets + Stripe metered billing |
| Deployability | Docker-first; web → Vercel optional; API/workers → Railway/AWS |
| Isolation from parent repo | All code under `ai/AI SaaS Workspace/` only |

---

## 2. High-Level Topology

```
                         ┌─────────────────────────────┐
                         │     Clients (Browser)       │
                         │  Next.js 15 App Router PWA  │
                         └──────────────┬──────────────┘
                                        │ HTTPS
                         ┌──────────────▼──────────────┐
                         │   CDN / Vercel Edge         │
                         │   Static + SSR + Middleware │
                         └──────────────┬──────────────┘
                                        │
              ┌─────────────────────────┼─────────────────────────┐
              │                         │                         │
              ▼                         ▼                         ▼
    ┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
    │  Nginx Gateway  │     │  Socket.IO GW   │     │  Stripe Webhooks│
    │  /api/v1/*      │     │  /realtime      │     │  /webhooks/*     │
    └────────┬────────┘     └────────┬────────┘     └────────┬────────┘
             │                       │                       │
             └───────────────────────┼───────────────────────┘
                                     ▼
                      ┌──────────────────────────┐
                      │     NestJS API Cluster   │
                      │  Controllers → Services  │
                      │  → Repositories (Prisma) │
                      │  Guards / Interceptors   │
                      └────────────┬─────────────┘
                                   │
        ┌──────────────────────────┼──────────────────────────┐
        ▼                          ▼                          ▼
┌───────────────┐        ┌─────────────────┐        ┌─────────────────┐
│  PostgreSQL   │        │  Redis          │        │  BullMQ Workers │
│  Primary +    │        │  Cache/Sessions │        │  AI / Email /   │
│  Read Replica │        │  Pub/Sub        │        │  Index / OCR    │
└───────────────┘        └─────────────────┘        └────────┬────────┘
                                                             │
                             ┌───────────────────────────────┼──────────┐
                             ▼                               ▼          ▼
                      ┌─────────────┐               ┌─────────────┐ ┌────────┐
                      │ OpenAI API  │               │ AWS S3      │ │ Resend │
                      └─────────────┘               └─────────────┘ └────────┘
```

---

## 3. Clean Architecture (Backend)

NestJS modules map to **features**, not layers alone. Inside each feature:

```
feature/
├── feature.module.ts
├── presentation/          # Controllers, Gateways, DTOs
│   ├── feature.controller.ts
│   └── dto/
├── application/           # Use-cases / Services
│   └── feature.service.ts
├── domain/                # Entities, enums, domain errors (framework-free)
│   ├── entities/
│   └── events/
└── infrastructure/        # Prisma repos, external clients
    ├── feature.repository.ts
    └── adapters/
```

### SOLID mapping

| Principle | Application |
|-----------|-------------|
| **S**ingle Responsibility | One service per use-case cluster (e.g. `ChatStreamingService` ≠ `ChatHistoryService`) |
| **O**pen/Closed | Strategy pattern for AI providers, storage drivers, email providers |
| **L**iskov | Repository interfaces swap Prisma ↔ in-memory for tests |
| **I**nterface Segregation | Narrow ports: `ITokenStore`, `IFileStorage`, `IAiCompletion` |
| **D**ependency Inversion | Controllers depend on abstract ports; Nest DI binds implementations |

### Cross-cutting Nest layers

| Layer | Role |
|-------|------|
| Controllers | HTTP/WS entry; map DTO → command |
| Guards | JWT, RBAC, workspace membership, plan limits |
| Interceptors | Logging, transform, cache, timeout |
| Pipes | Zod/class-validator validation |
| Filters | Domain → HTTP error mapping |
| Middleware | Request ID, tenant context, rate-limit headers |
| Decorators | `@CurrentUser()`, `@Workspace()`, `@Permissions()` |

---

## 4. Frontend Architecture

```
apps/web/
├── app/                    # App Router (routes + layouts)
│   ├── (marketing)/        # Public landing, pricing
│   ├── (auth)/             # Login, register, OAuth callbacks
│   ├── (app)/              # Authenticated shell
│   │   ├── dashboard/
│   │   ├── chat/
│   │   ├── documents/
│   │   ├── projects/
│   │   ├── settings/
│   │   └── admin/
│   └── api/                # BFF routes only when needed (OAuth cookie bridge)
├── components/             # Feature UI + shared primitives
├── features/               # Domain hooks, stores, query keys
├── lib/                    # API client, auth, socket, utils
└── stores/                 # Zustand (UI state only)
```

### State ownership

| State type | Owner |
|------------|-------|
| Server data | TanStack Query (cache, invalidation, infinite queries) |
| Auth session | Secure httpOnly cookies + Zustand session mirror (non-secret) |
| UI (sidebar, theme, command palette) | Zustand |
| Forms | React Hook Form + Zod |
| Realtime presence | Socket.IO client + local ephemeral store |

**Rule:** Never put API payloads in Zustand as source of truth.

---

## 5. Bounded Contexts (Domain Modules)

```
┌─────────────────────────────────────────────────────────────────┐
│                         Platform Kernel                          │
│  Identity · RBAC · Workspaces · Billing · Audit · Notifications │
└─────────────────────────────────────────────────────────────────┘
          │              │               │              │
          ▼              ▼               ▼              ▼
   ┌───────────┐  ┌───────────┐  ┌────────────┐  ┌───────────┐
   │ AI Chat   │  │ Documents │  │ Projects   │  │ Search    │
   │ Streaming │  │ OCR/Index │  │ Tasks/PM   │  │ FTS/Meili │
   └───────────┘  └───────────┘  └────────────┘  └───────────┘
          │              │               │
          └──────────────┴───────────────┘
                         │
                         ▼
              ┌─────────────────────┐
              │ Collaboration Bus   │
              │ Socket.IO + Redis   │
              └─────────────────────┘
```

| Context | Owns | Key invariants |
|---------|------|----------------|
| Identity | Users, sessions, devices, 2FA, OAuth | One primary email; refresh tokens rotatable |
| Workspace | Tenants, memberships, roles, invites | Owner always ≥1; soft-delete before hard-delete |
| Billing | Plans, subscriptions, invoices, usage | Usage checked before AI/storage ops |
| AI Chat | Conversations, messages, folders, prompts | Stream tokens never persisted as secrets |
| Documents | Files, versions, embeddings metadata | Signed URL only; no public buckets |
| Projects | Boards, tasks, sprints, time | Workspace-scoped; activity audit |
| Notifications | In-app, email, push prefs | Idempotent delivery keys |
| Admin | Feature flags, announcements, system | Super-admin only |

---

## 6. Multi-Tenancy Model

**Strategy:** Shared database, shared schema, **workspace_id** on every tenant table.

### Isolation enforcement (defense in depth)

1. **JWT claims** include `sub` (userId); never trust client-sent `workspaceId` alone.
2. **WorkspaceGuard** verifies membership + role for `:workspaceId` route param.
3. **Prisma middleware / repository helpers** always inject `where: { workspaceId }`.
4. **RLS (optional Phase 2):** PostgreSQL Row Level Security with `SET LOCAL app.workspace_id`.

### Role hierarchy (RBAC)

```
Owner > Manager > Member > Guest
Admin (platform) is orthogonal — system-wide, not workspace-scoped
```

| Capability | Owner | Manager | Member | Guest |
|------------|:-----:|:-------:|:------:|:-----:|
| Billing | ✓ | | | |
| Delete workspace | ✓ | | | |
| Invite / roles | ✓ | ✓ | | |
| Manage projects | ✓ | ✓ | ✓ | |
| AI chat | ✓ | ✓ | ✓ | read |
| Documents write | ✓ | ✓ | ✓ | |
| Documents read | ✓ | ✓ | ✓ | ✓ |

Permissions are stored as string codes (`workspace:invite`, `task:delete`) and checked via `@Permissions()`.

---

## 7. API Design

| Concern | Decision |
|---------|----------|
| Style | REST `/api/v1/...` (+ OpenAPI/Swagger) |
| Versioning | URI version (`v1`); breaking changes → `v2` |
| Auth | Bearer access token (15m) + httpOnly refresh cookie |
| Errors | RFC 7807 Problem Details (`type`, `title`, `status`, `detail`, `traceId`) |
| Pagination | Cursor-based for feeds; offset for admin tables |
| Idempotency | `Idempotency-Key` on payments & invites |
| Rate limits | Redis sliding window per IP / user / workspace |

### Representative resource map

```
POST   /api/v1/auth/register
POST   /api/v1/auth/login
POST   /api/v1/auth/refresh
POST   /api/v1/auth/logout
...
GET    /api/v1/workspaces
POST   /api/v1/workspaces
GET    /api/v1/workspaces/:id
...
GET    /api/v1/workspaces/:id/chats
POST   /api/v1/workspaces/:id/chats/:chatId/messages   # SSE or WS stream
...
GET    /api/v1/workspaces/:id/documents
POST   /api/v1/workspaces/:id/documents/upload
...
GET    /api/v1/workspaces/:id/projects
...
GET    /api/v1/admin/users
```

AI streaming: prefer **SSE** (`text/event-stream`) for chat completion; Socket.IO for presence/collab.

---

## 8. Real-Time Collaboration

```
Client A ──┐
Client B ──┼── Socket.IO ── Nest Gateway ── Redis Adapter ── fan-out
Client C ──┘         │
                     ├── room: workspace:{id}
                     ├── room: project:{id}
                     └── room: chat:{id}
```

Events (examples):

- `presence:join` / `presence:leave`
- `typing:start` / `typing:stop`
- `task:updated`
- `comment:created`
- `notification:new`

Auth: JWT on socket handshake; same WorkspaceGuard semantics.

---

## 9. Background Jobs (BullMQ)

| Queue | Purpose | Concurrency |
|-------|---------|-------------|
| `email` | Verification, invites, billing receipts | High |
| `notifications` | Fan-out in-app + push | High |
| `ai-process` | Summaries, embeddings, generation jobs | Low (cost) |
| `document-index` | OCR, parse, FTS index | Medium |
| `billing` | Usage aggregation, Stripe sync | Low |
| `cleanup` | Expired tokens, soft-deleted GC | Cron |

Failed jobs → exponential backoff → dead-letter → Sentry alert.

---

## 10. Caching Strategy

| Key pattern | TTL | Invalidation |
|-------------|-----|--------------|
| `session:{userId}` | 15m | Logout / password change |
| `ws:members:{workspaceId}` | 5m | Invite / role change |
| `plan:limits:{workspaceId}` | 1m | Stripe webhook |
| `search:hot:{hash}` | 30s | Write-through on mutate |

Cache-aside for reads; never cache PII longer than session needs.

---

## 11. Storage & Files

1. Client requests upload → API validates MIME/size/quota.
2. API returns **S3 pre-signed PUT URL** (+ object key).
3. Client uploads directly to S3.
4. Client confirms → API creates `Document` row + enqueues indexing.
5. Downloads via short-lived **signed GET URLs**.

Images optionally piped through Cloudinary for transforms (optional adapter).

---

## 12. AI Integration Architecture

```
UI ──► ChatController ──► ChatStreamingService
                              │
                              ├── UsageGuard (plan limits)
                              ├── PromptBuilder (system + memory + RAG)
                              ├── OpenAiAdapter (stream)
                              └── MessageRepository (persist on finish)
```

Capabilities (adapters behind `IAiProvider`):

- Chat (streaming)
- Document summary / Q&A
- Email writer
- Blog generator
- Code assistant

**RAG path:** Document chunks → embeddings (metadata in PG; vectors Phase 1: pgvector) → top-k retrieval → prompt injection.

---

## 13. Billing Architecture

```
Stripe Customer ←→ Workspace
Stripe Subscription ←→ Plan (Free | Pro | Enterprise)
Stripe Metered Usage ←→ AI tokens / storage GB
Webhook → BillingService → update quotas + invoices
```

Guards check remaining quota **before** expensive AI/storage operations.

---

## 14. Observability

| Concern | Tool |
|---------|------|
| Errors | Sentry (web + API) |
| Metrics | Prometheus + Grafana |
| Logs | Structured JSON (`traceId`, `userId`, `workspaceId`) |
| Health | `/health/live`, `/health/ready` (DB + Redis) |

---

## 15. Deployment Topology

### Local / Staging

Docker Compose: `postgres`, `redis`, `api`, `worker`, `web`, `nginx`.

### Production (recommended)

| Service | Host |
|---------|------|
| `web` | Vercel (or container) |
| `api` + `worker` | Railway / ECS / Fly |
| `postgres` | RDS / Neon / Railway |
| `redis` | ElastiCache / Upstash |
| `files` | S3 |
| `edge` | Cloudflare / Nginx |

CI: GitHub Actions → lint → test → build images → deploy.

---

## 16. Scalability Path

| Phase | Scale lever |
|-------|-------------|
| MVP | Single API + worker, 1 PG, 1 Redis |
| Growth | API replicas + Redis Socket.IO adapter |
| Scale | Read replica, pgvector, Meilisearch, queue sharding |
| Enterprise | Per-tenant encryption keys, SSO/SAML, dedicated workers |

---

## 17. Explicit Non-Goals (Phase 1)

- Mobile native apps (responsive web first)
- Self-hosted LLM (OpenAI primary; abstraction ready)
- Multi-region active-active
- Custom plugin marketplace

These are designed for later without breaking the core model.

---

## Next Step

**Step 2 — Folder Structure:** scaffold the Turborepo/pnpm monorepo under `apps/`, `packages/`, `docker/`, `.github/`, with package manifests and path aliases — no business logic yet.

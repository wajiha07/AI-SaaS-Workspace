# Architecture Decision Records (ADRs)

Records of significant technical decisions for AI Workspace Pro.

---

## ADR-001: Monorepo with pnpm + Turborepo

**Status:** Accepted  
**Context:** Frontend, backend, shared types, and UI kit must ship together without version drift.  
**Decision:** pnpm workspaces + Turborepo under `ai/AI SaaS Workspace/`.  
**Consequences:** Shared Zod schemas and types stay in sync; CI can build affected packages only; slightly higher initial tooling complexity.

---

## ADR-002: NestJS Clean Architecture (Feature Modules)

**Status:** Accepted  
**Context:** Large domain surface (auth, AI, PM, billing) risks becoming a ball of mud.  
**Decision:** Feature modules with presentation / application / domain / infrastructure layers. Controllers never call Prisma directly.  
**Consequences:** More files; clearer testability and ownership boundaries.

---

## ADR-003: Shared PostgreSQL Schema + workspace_id Tenancy

**Status:** Accepted  
**Context:** Need strong isolation without operational cost of DB-per-tenant at launch.  
**Decision:** Shared schema; every tenant table includes `workspace_id`; enforce via Guards + repository helpers; optional RLS later.  
**Consequences:** Simpler ops; must be disciplined about query scoping; RLS as Phase-2 hardening.

---

## ADR-004: JWT Access + Rotating Refresh Tokens

**Status:** Accepted  
**Context:** Stateless APIs need secure session continuity across devices.  
**Decision:** Short-lived access JWT (15m) + opaque refresh tokens stored hashed in Redis/DB with rotation and reuse detection.  
**Consequences:** Logout and device revoke work correctly; stolen refresh reuse triggers family revocation.

---

## ADR-005: TanStack Query for Server State; Zustand for UI

**Status:** Accepted  
**Context:** Mixing server cache into global stores causes stale UI bugs.  
**Decision:** TanStack Query owns remote data; Zustand owns ephemeral UI only.  
**Consequences:** Clear invalidation story; fewer custom cache bugs.

---

## ADR-006: OpenAI Behind Provider Port

**Status:** Accepted  
**Context:** Models and vendors change; cost and compliance may require alternatives.  
**Decision:** `IAiProvider` interface with OpenAI adapter first; streaming normalized to SSE events.  
**Consequences:** Easy to add Anthropic/Azure later without rewriting features.

---

## ADR-007: Direct-to-S3 Uploads via Pre-signed URLs

**Status:** Accepted  
**Context:** Proxying large files through Nest wastes bandwidth and memory.  
**Decision:** API issues pre-signed PUT; client uploads to S3; confirm endpoint creates DB row.  
**Consequences:** Faster uploads; need CORS + MIME validation + virus-scan job (Phase 2).

---

## ADR-008: BullMQ for All Async Work

**Status:** Accepted  
**Context:** AI, email, indexing must not block request threads.  
**Decision:** Dedicated worker process consuming BullMQ queues backed by Redis.  
**Consequences:** Horizontal worker scale; need dead-letter monitoring.

---

## ADR-009: Socket.IO + Redis Adapter for Realtime

**Status:** Accepted  
**Context:** Multi-instance API must fan out presence and live updates.  
**Decision:** Socket.IO with Redis pub/sub adapter; JWT on handshake.  
**Consequences:** Sticky sessions not required; Redis becomes critical path for realtime.

---

## ADR-010: Stripe as System of Record for Billing

**Status:** Accepted  
**Context:** Avoid reinventing tax, invoices, SCA, dunning.  
**Decision:** Stripe Checkout/Portal + webhooks update local subscription & quota mirrors.  
**Consequences:** Local DB is a cache of Stripe; webhooks must be idempotent.

---

## ADR-011: PostgreSQL Full-Text Search First; Meilisearch Optional

**Status:** Accepted  
**Context:** Global search across chats, docs, tasks needed early.  
**Decision:** Phase 1: Postgres `tsvector` + GIN. Phase 2: Meilisearch if latency/relevance demands.  
**Consequences:** Fewer moving parts at launch; migration path documented.

---

## ADR-012: API Versioning via `/api/v1`

**Status:** Accepted  
**Context:** Mobile/web clients will lag behind backend releases.  
**Decision:** URI versioning; Swagger per version; deprecate with headers.  
**Consequences:** Duplicate controllers when breaking; predictable client upgrades.

---

## ADR-013: Isolation from Parent Wakil Repo

**Status:** Accepted  
**Context:** Parent repo is an unrelated product; contamination is a hard risk.  
**Decision:** Entire platform lives under `ai/AI SaaS Workspace/`. No edits to parent `src/`, configs, or package.json.  
**Consequences:** Self-contained monorepo; may duplicate tooling configs intentionally.

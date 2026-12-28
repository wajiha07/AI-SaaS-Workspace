# Folder Structure — AI Workspace Pro

**Step 2 deliverable.** Monorepo scaffold under `ai/AI SaaS Workspace/`.

---

## Tree

```
ai/AI SaaS Workspace/
├── .github/
│   └── workflows/
│       └── ci.yml                 # Lint, typecheck, test (deploy in Step 10)
├── .env.example                   # All env vars documented
├── .gitignore
├── .npmrc
├── .prettierrc
├── package.json                   # Root scripts (turbo)
├── pnpm-workspace.yaml
├── turbo.json
├── README.md
│
├── apps/
│   ├── web/                       # Next.js 15 (App Router) + React 19
│   │   ├── public/
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── (marketing)/   # Landing, pricing, about
│   │   │   │   ├── (auth)/        # Login, register, password flows
│   │   │   │   ├── (app)/         # Authenticated shell
│   │   │   │   │   ├── dashboard/
│   │   │   │   │   ├── chat/
│   │   │   │   │   ├── documents/
│   │   │   │   │   ├── projects/
│   │   │   │   │   ├── search/
│   │   │   │   │   ├── settings/
│   │   │   │   │   └── admin/
│   │   │   │   ├── layout.tsx
│   │   │   │   └── page.tsx       # Marketing hero
│   │   │   ├── components/        # providers, layout, shared
│   │   │   ├── features/          # Domain hooks & feature UI
│   │   │   ├── lib/               # api-client, utils
│   │   │   ├── stores/            # Zustand (UI only)
│   │   │   ├── hooks/
│   │   │   ├── styles/
│   │   │   └── types/
│   │   ├── next.config.ts
│   │   ├── tailwind.config.ts
│   │   ├── tsconfig.json          # path aliases @/*, @ai-workspace/*
│   │   └── package.json
│   │
│   └── server/                    # NestJS API + workers
│       ├── prisma/                # Schema in Step 3
│       ├── src/
│       │   ├── main.ts
│       │   ├── app.module.ts
│       │   ├── config/
│       │   ├── prisma/
│       │   ├── common/            # filters, guards, middleware, pipes…
│       │   ├── modules/           # Feature modules (Clean Architecture)
│       │   │   ├── auth/
│       │   │   ├── users/
│       │   │   ├── workspaces/
│       │   │   ├── billing/
│       │   │   ├── ai-chat/
│       │   │   ├── documents/
│       │   │   ├── projects/
│       │   │   ├── notifications/
│       │   │   ├── search/
│       │   │   ├── admin/
│       │   │   ├── audit/
│       │   │   └── health/
│       │   ├── workers/           # BullMQ processors (later)
│       │   └── gateway/           # Socket.IO (later)
│       ├── test/
│       ├── nest-cli.json
│       ├── tsconfig.json
│       └── package.json
│
├── packages/
│   ├── config/                    # ESLint, TSConfig, Tailwind presets
│   ├── shared/                    # Types, Zod schemas, constants, utils
│   └── ui/                        # Shadcn-style primitives (Button, cn, tokens)
│
├── docker/
│   ├── docker-compose.yml         # Postgres + Redis (local infra)
│   ├── nginx/default.conf
│   └── scripts/
│
└── docs/
    ├── architecture/              # Step 1
    ├── diagrams/                  # Step 1
    ├── api/                       # OpenAPI notes (later)
    ├── guides/                    # Deploy guides (Step 10)
    └── FOLDER_STRUCTURE.md        # This file
```

---

## Package Names

| Package | Name |
|---------|------|
| Root | `ai-workspace-pro` |
| Web | `@ai-workspace/web` |
| Server | `@ai-workspace/server` |
| Shared | `@ai-workspace/shared` |
| UI | `@ai-workspace/ui` |
| Config | `@ai-workspace/config` |

---

## Path Aliases

| Alias | Resolves to |
|-------|-------------|
| `@/*` | `apps/web/src/*` or `apps/server/src/*` |
| `@ai-workspace/shared` | `packages/shared/src` |
| `@ai-workspace/ui` | `packages/ui/src` |
| `@ai-workspace/config/*` | `packages/config/*` |

---

## Nest Feature Module Layout

Every domain module follows:

```
modules/<feature>/
├── <feature>.module.ts
├── presentation/       # Controllers, DTOs, gateways
├── application/        # Services / use-cases
├── domain/             # Entities, events (framework-free)
│   ├── entities/
│   └── events/
└── infrastructure/     # Repositories, external adapters
```

---

## Clean Architecture Decision (recap)

- Controllers never import Prisma.
- Services depend on repository ports (wired in infrastructure).
- Shared Zod schemas in `@ai-workspace/shared` keep web forms + API validation aligned.
- UI primitives live in `@ai-workspace/ui` so web + future surfaces share design tokens.

---

## Local Commands (after `pnpm install`)

```bash
cd "ai/AI SaaS Workspace"
pnpm install
pnpm docker:up          # postgres + redis
pnpm dev                # turbo: web :3001 + server :4000
```

> Web uses port **3001** to avoid colliding with the parent Wakil app on 3000.

---

## What is intentionally deferred

| Item | Step |
|------|------|
| Full Prisma schema | 3 |
| REST endpoints & Swagger completeness | 4 |
| JWT / OAuth / 2FA | 5 |
| Full UI screens | 6–9 |
| Production Docker images & deploy | 10 ✅ |

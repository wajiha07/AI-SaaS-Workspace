# AI Workspace Pro

A collaborative AI productivity platform for individuals and teams. Create workspaces, chat with AI, turn conversations into tasks, manage projects, ask questions about documents, and work together in real time.

It is built as a TypeScript monorepo: a Next.js app, a NestJS API, and shared packages. The product is multi-tenant (one Postgres database, every tenant row scoped by `workspaceId`).

---

## Features

### Authentication and access

- Email and password registration and login
- JWT access tokens with rotating refresh tokens
- Email verification and password reset
- TOTP two-factor authentication, including a login challenge
- Google and GitHub login (enabled when OAuth credentials are set)
- Session list and revoke, device list and revoke
- Roles: Owner, Manager, Member, Guest, plus platform Admin / Super Admin
- Permission checks on API routes

### Workspaces and teams

- Create and switch workspaces
- Invite members by email and accept an invite token
- Assign workspace roles
- Teams with members, and projects linked to a team
- Workspace settings

### AI chat

- ChatGPT-style conversations with streaming replies (SSE)
- OpenAI when `OPENAI_API_KEY` is set; local mock replies when the key is missing or the account is out of credits
- Markdown rendering, copy, regenerate, and stop generation
- Pin, rename, delete, and search chats
- Folders, chat export to Markdown, and a per-chat system prompt
- Model picker (`gpt-4o`, `gpt-4o-mini`, `gpt-4.1-mini`)
- **Workspace AI memory** — instructions and a default model applied to every chat
- **Turn a reply into tasks** — hover **Tasks**, or type `/tasks`
- Live typing and presence over Socket.IO
- Monthly token quotas by plan

### AI Studio

- Generate a summary, email, blog draft, or code answer
- Save and reuse prompt templates
- Token and model usage shown on the result

### Documents

- Document library with status and summary
- Index pasted text into chunks (sync or a BullMQ job)
- Ask a question about one document and get an answer with citations

### Projects

- Project list and a Kanban board (To do, In progress, In review, Done)
- Calendar of tasks that have a due date, including a workspace calendar
- Sprints (create and mark one active)
- Task comments
- Time tracking (start and stop a timer)
- Live task and comment updates for other members in the workspace

### Team messages

- Channels separate from AI chat (for example `#general`)
- Post, edit, and delete your own messages
- New messages broadcast over Socket.IO

### Dashboard, search, and notifications

- Workspace dashboard: counts, AI token chart, task status, recent work, and activity
- Global search across projects, tasks, documents, and chats
- Command palette (`⌘K`)
- `@mentions` in comments and channels, and a reminder a day before a task is due
- In-app notifications and notification preferences (in-app, email, push, product updates)

### Billing

- Free, Pro, and Enterprise plan limits
- Usage, invoices, and payment history
- Stripe Checkout, Customer Portal, and webhooks when Stripe keys are set

### Admin

- Platform dashboard and analytics
- Users, workspaces, plan overrides
- Subscriptions, payments, and audit logs
- Feature flags and announcements
- Admin screens are limited to `ADMIN` and `SUPER_ADMIN`

### Security and operations

- Helmet, rate limiting, validation pipes, and problem-details errors
- Swagger at `/docs`
- Audit logs and activity logs
- Redis, BullMQ worker entrypoint, Docker Compose, and GitHub Actions CI
- Health checks: `/api/v1/health/live` and `/api/v1/health/ready`

---

## Tech stack

| Layer | Choice |
|-------|--------|
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, TanStack Query, Zustand, Framer Motion |
| Backend | NestJS, Prisma, PostgreSQL, Redis, BullMQ, Socket.IO |
| Auth | JWT, refresh rotation, Passport, OAuth, TOTP |
| AI | OpenAI Chat Completions (streaming), mock fallback |
| Payments | Stripe |
| Email | Resend when `RESEND_API_KEY` is set; otherwise a dev token in the API response |
| Infra | pnpm workspaces, Turborepo, Docker, Nginx, GitHub Actions |

---

## Monorepo

```
apps/web          Next.js app
apps/server       NestJS API, Prisma schema, workers
packages/ui       Shared UI components
packages/shared   Types, Zod schemas, permissions, plan limits
packages/config   Shared TypeScript, ESLint, and Tailwind presets
docs/             Architecture, API, and deployment guides
docker/           Compose, Dockerfiles, Nginx
.github/          CI
```

---

## Run locally

Node **20+** and **pnpm 9.15**. Postgres and Redis must be running (Homebrew or `pnpm docker:up` when Docker is available).

```bash
corepack enable && corepack prepare pnpm@9.15.0 --activate
cp .env.example .env
pnpm install
pnpm db:migrate && pnpm db:seed
pnpm dev
```

| Service | URL |
|---------|-----|
| Web | http://localhost:3002 |
| API | http://localhost:4000/api/v1 |
| Swagger | http://localhost:4000/docs |

The web app uses port **3002** so it does not collide with another app on 3001. CORS `APP_URL` in `.env` should match that origin.

### Seed logins

| Email | Password | Access |
|-------|----------|--------|
| `demo@aiworkspace.pro` | `Password123!` | Owner of the `demo` workspace |
| `admin@aiworkspace.pro` | `Password123!` | Platform super admin |

Set `OPENAI_API_KEY` in `apps/server/.env` for live models. Without credits or a key, chat falls back to the local mock and shows a notice.

---

## Production

```bash
cp .env.production.example .env
# set POSTGRES_PASSWORD and the JWT secrets in .env
pnpm docker:up:app
```

Deployment steps for Compose, Vercel, and Railway are in [docs/guides/DEPLOYMENT.md](./docs/guides/DEPLOYMENT.md).

---

## Docs

- [System architecture](./docs/architecture/SYSTEM_ARCHITECTURE.md)
- [Database schema](./docs/DATABASE_SCHEMA.md)
- [API](./docs/api/API.md)
- [Authentication](./docs/api/AUTH.md)
- [AI](./docs/api/AI.md)
- [Dashboard](./docs/api/DASHBOARD.md)
- [Admin](./docs/api/ADMIN.md)
- [Deployment](./docs/guides/DEPLOYMENT.md)

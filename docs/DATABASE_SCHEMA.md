# Database Schema — AI Workspace Pro

PostgreSQL via Prisma ORM. Covers the full product domain list from the project brief.

---

## Requirement checklist

| Required entity | Table(s) | Status |
|-----------------|----------|--------|
| Users | `users` (+ auth: `accounts`, `sessions`, `devices`, tokens) | Complete |
| Workspaces | `workspaces`, `workspace_members`, `workspace_invites` | Complete |
| Teams | `teams`, `team_members` | Complete (+ User FK) |
| Projects | `projects`, `sprints`, `labels` | Complete |
| Tasks | `tasks`, `task_labels`, `task_attachments`, `time_entries` | Complete |
| Comments | `task_comments` | Complete |
| Messages | `channels`, `channel_members`, `messages` | Complete (collab chat) |
| AI Chats | `chats`, `chat_folders` | Complete |
| Chat Messages | `chat_messages` | Complete (AI turns) |
| Subscriptions | `subscriptions` | Complete |
| Payments | `payments` | Complete |
| Invoices | `invoices` | Complete |
| Documents | `documents`, `document_folders`, `document_versions`, `document_chunks` | Complete |
| Notifications | `notifications`, `notification_preferences` | Complete |
| Audit Logs | `audit_logs` | Complete |
| Activity Logs | `activity_logs` | Complete |

**Note:** `messages` (workspace channels) is separate from `chat_messages` (AI conversations).

---

## Tenancy model

- Shared database + shared schema
- Tenant tables carry `workspaceId`
- Soft-delete (`deletedAt`) on User, Workspace, Project, Task, Document, Chat, Message
- Platform roles (`USER` | `ADMIN` | `SUPER_ADMIN`) are orthogonal to workspace roles

---

## Domain groups

| Group | Tables |
|-------|--------|
| Identity | `users`, `accounts`, `sessions`, `devices`, `email_verification_tokens`, `password_reset_tokens` |
| Workspaces | `workspaces`, `workspace_members`, `workspace_invites`, `teams`, `team_members` |
| Billing | `subscriptions`, `payments`, `invoices`, `usage_records`, `stripe_webhook_events` |
| Projects | `projects`, `sprints`, `labels`, `tasks`, `task_labels`, `task_comments`, `task_attachments`, `time_entries` |
| Documents | `document_folders`, `documents`, `document_versions`, `document_chunks` |
| AI Chat | `chat_folders`, `chats`, `chat_messages`, `prompt_templates` |
| Collab messages | `channels`, `channel_members`, `messages` |
| Comms / Logs | `notifications`, `notification_preferences`, `audit_logs`, `activity_logs` |
| Platform | `feature_flags`, `announcements` |

---

## APIs wired to schema

| Domain | Endpoints |
|--------|-----------|
| Teams | `GET/POST /workspaces/:id/teams`, members CRUD |
| Messages | `GET/POST …/channels`, `…/channels/:id/messages` |
| Activity | `GET /workspaces/:id/activity` |
| Audit | `GET /workspaces/:id/audit-logs` |

Task create/update/comment and channel/message actions write `activity_logs`.

---

## Commands

```bash
cd "AI SaaS Workspace"
pnpm --filter @ai-workspace/server db:generate
pnpm --filter @ai-workspace/server exec prisma migrate deploy
pnpm --filter @ai-workspace/server db:seed
```

---

## Seed credentials

| Email | Password | Role |
|-------|----------|------|
| `admin@aiworkspace.pro` | `Password123!` | SUPER_ADMIN |
| `demo@aiworkspace.pro` | `Password123!` | Workspace OWNER (`demo`) |

Seed also creates team **Core Product**, channel **#general**, and a sample activity log.

---

## ER diagram

See [ER_DIAGRAM.md](../diagrams/ER_DIAGRAM.md).

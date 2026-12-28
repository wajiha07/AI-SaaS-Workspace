# API Reference — AI Workspace Pro

Base URL: `http://localhost:4000/api/v1`  
Swagger UI: `http://localhost:4000/docs`

All non-`@Public` routes require `Authorization: Bearer <accessToken>`.

Refresh token is also set as httpOnly cookie `awp_refresh`.

---

## Auth

See [AUTH.md](./AUTH.md) for the full authentication surface (2FA, OAuth, email verify, devices).

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/auth/register` | Public | Create account |
| POST | `/auth/login` | Public | Login (JWT + refresh / 2FA challenge) |
| POST | `/auth/2fa/challenge` | Public | Complete 2FA login |
| POST | `/auth/refresh` | Public | Rotate refresh token |
| POST | `/auth/logout` | Bearer | Revoke session |
| GET | `/auth/me` | Bearer | Current user |

## Users

| Method | Path | Description |
|--------|------|-------------|
| GET | `/users/me` | Profile |
| PATCH | `/users/me` | Update profile |

## Workspaces

| Method | Path | Permission |
|--------|------|------------|
| GET | `/workspaces` | — |
| POST | `/workspaces` | — |
| GET | `/workspaces/:workspaceId` | `workspace:read` |
| PATCH | `/workspaces/:workspaceId` | `workspace:update` |
| DELETE | `/workspaces/:workspaceId` | `workspace:delete` |
| GET | `/workspaces/:workspaceId/members` | `workspace:read` |
| GET/POST | `/workspaces/:workspaceId/invites` | `workspace:invite` |
| POST | `/workspaces/invites/accept` | signed in with the invited email |
| PATCH | `/workspaces/:workspaceId/members/:userId` | `workspace:invite` |
| DELETE | `/workspaces/:workspaceId/members/:userId` | `workspace:invite` |

## Projects & Tasks

| Method | Path | Permission |
|--------|------|------------|
| GET/POST | `/workspaces/:id/projects` | read / `project:create` |
| GET/PATCH/DELETE | `/workspaces/:id/projects/:projectId` | read / update / delete |
| GET/POST | `/workspaces/:id/projects/:projectId/tasks` | read / `task:create` |
| PATCH/DELETE | `/workspaces/:id/tasks/:taskId` | `task:update` / `task:delete` |
| GET/POST | `/workspaces/:id/tasks/:taskId/comments` | read / `task:update` |

## Documents

| Method | Path | Permission |
|--------|------|------------|
| GET | `/workspaces/:id/documents` | `document:read` |
| GET | `/workspaces/:id/documents/:documentId` | `document:read` |
| POST | `/workspaces/:id/documents/presign` | `document:write` |
| POST | `/workspaces/:id/documents/confirm` | `document:write` |
| GET | `/workspaces/:id/documents/:documentId/download` | `document:read` |
| DELETE | `/workspaces/:id/documents/:documentId` | `document:delete` |

## AI Chat

| Method | Path | Permission |
|--------|------|------------|
| GET/POST | `/workspaces/:id/chats` | read / write |
| GET/PATCH/DELETE | `/workspaces/:id/chats/:chatId` | read / write / delete |
| POST/DELETE | `/workspaces/:id/chats/:chatId/pin` | write |
| POST | `/workspaces/:id/chats/:chatId/messages` | write (non-streaming completion) |
| POST | `/workspaces/:id/chats/:chatId/messages/stream` | write (**SSE** streaming) |
| POST | `/workspaces/:id/ai/generate` | write (`summary` \| `email` \| `blog` \| `code`) |

See [AI.md](./AI.md) for SSE event shapes, quota, and provider selection.

## Billing / Search / Notifications / Admin / Dashboard

| Area | Prefix |
|------|--------|
| Dashboard | `GET /workspaces/:id/dashboard` — see [DASHBOARD.md](./DASHBOARD.md) |
| Billing | `/workspaces/:id/billing/*` |
| Search | `/workspaces/:id/search?q=` |
| Audit | `/workspaces/:id/audit-logs` |
| Notifications | `/notifications` |
| Admin | `/admin/*` (platform ADMIN+) — see [ADMIN.md](./ADMIN.md) |
| Health | `/health/live`, `/health/ready` |

---

## Example (seed user)

```bash
curl -s -X POST http://localhost:4000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"demo@aiworkspace.pro","password":"Password123!"}'
```

Use returned `accessToken` as Bearer for subsequent calls.

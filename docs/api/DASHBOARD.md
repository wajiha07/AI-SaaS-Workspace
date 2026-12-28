# Workspace Dashboard — Step 8

Member-facing overview for a single workspace.

---

## Endpoint

| Method | Path | Permission |
|--------|------|------------|
| GET | `/workspaces/:workspaceId/dashboard` | `workspace:read` |

Returns a single aggregated payload so the UI avoids N+1 list calls.

### Response (shape)

- `counts` — projects, tasks, openTasks, chats, documents, members
- `week` — chatsCreated, documentsAdded, tasksCompleted (last 7 days)
- `tasksByStatus` — board distribution
- `usage` — plan + AI tokens / storage vs plan limits
- `aiUsageSeries` — daily AI token spend (14 days) for charts
- `recentProjects` / `recentChats` / `recentDocuments`
- `myTasks` — open tasks assigned to the current user
- `activity` — latest `ActivityLog` rows
- `unreadNotifications`

---

## Frontend

Route: `/dashboard`

Widgets:

1. KPI row (projects, chats, documents, members)
2. AI token area chart + quota bars
3. Tasks-by-status bar chart
4. My open tasks
5. Recent lists + activity feed + quick links

Uses TanStack Query (`['dashboard', workspaceId]`) with 60s refresh. Charts via Recharts.

---

## Files

| Path | Role |
|------|------|
| `apps/server/src/modules/dashboard/` | Nest module |
| `apps/web/src/app/(app)/dashboard/page.tsx` | UI |
| `apps/web/src/lib/api.ts` → `dashboardApi` | Client |

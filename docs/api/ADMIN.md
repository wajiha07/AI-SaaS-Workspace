# Platform Admin Panel — Step 9

Platform-wide operations for `ADMIN` / `SUPER_ADMIN` roles (orthogonal to workspace RBAC).

---

## Access

- Guard: `AdminGuard` on all `/admin/*` routes
- Seed login: `admin@aiworkspace.pro` / `Password123!` (`SUPER_ADMIN`)
- Web: `/admin` — `AdminGate` redirects non-admins to `/dashboard`
- Sidebar shows **Admin** only when `platformRole` is ADMIN or SUPER_ADMIN

---

## Endpoints

| Method | Path | Notes |
|--------|------|-------|
| GET | `/admin/dashboard` | KPIs, plan mix, signup series |
| GET | `/admin/analytics` | Dashboard + top workspaces by tokens |
| GET | `/admin/users` | Paginated + `q` / `role` filters |
| PATCH | `/admin/users/:id/role` | Role change (SUPER_ADMIN rules) |
| DELETE | `/admin/users/:id` | Soft-delete |
| GET | `/admin/workspaces` | Paginated tenants |
| PATCH | `/admin/workspaces/:id/plan` | `planOverride` |
| GET/PATCH | `/admin/feature-flags` | List / toggle |
| GET/POST/PATCH | `/admin/announcements` | CRUD-lite |
| GET | `/admin/subscriptions` | All subs |
| GET | `/admin/payments` | All payments |
| GET | `/admin/logs` | Platform audit trail |

Mutations write `AuditLog` rows (`ROLE_CHANGE`, `UPDATE`, `DELETE`, `CREATE`, `ADMIN`).

---

## UI routes

`/admin`, `/admin/analytics`, `/admin/users`, `/admin/workspaces`, `/admin/subscriptions`, `/admin/payments`, `/admin/feature-flags`, `/admin/announcements`, `/admin/logs`, `/admin/settings`

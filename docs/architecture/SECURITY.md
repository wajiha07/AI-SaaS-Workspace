# Security Architecture — AI Workspace Pro

---

## 1. Threat Model (Summary)

| Asset | Threat | Mitigation |
|-------|--------|------------|
| User credentials | Credential stuffing, phishing | Argon2id/bcrypt, rate limits, 2FA, email verify |
| Sessions | Token theft | Short JWT, refresh rotation, reuse detection, secure cookies |
| Workspace data | Cross-tenant access | Membership guards, scoped repos, audit logs |
| Files | Unauthorized download | Private S3, signed URLs, short TTL |
| AI prompts | Prompt injection / data leak | Sanitize uploads, no secrets in prompts, usage audit |
| Billing | Webhook spoofing | Stripe signature verification, idempotency keys |
| API | Abuse / DoS | Helmet, Redis rate limits, WAF (prod) |

---

## 2. Authentication Flow

```
Register → Email Verify → Login
   │                       │
   │                       ├── Access JWT (15m, memory/header)
   │                       └── Refresh (httpOnly, Secure, SameSite=Lax)
   │
OAuth (Google/GitHub) → Link or create user → same token pair
   │
2FA (TOTP) → challenge after password/OAuth when enabled
```

### Refresh rotation

1. Client presents refresh token.
2. Server validates hash, issues new access + refresh.
3. Old refresh marked rotated; reuse of old token → revoke entire token family.
4. Device list shows sessions; user can revoke per device.

---

## 3. Authorization

- **Authentication Guard:** Validates JWT signature & expiry.
- **Workspace Membership Guard:** Ensures user ∈ workspace.
- **Permissions Guard:** Checks role → permission codes.
- **Plan Guard:** Enforces Free/Pro/Enterprise quotas.
- **Admin Guard:** Platform super-admin routes only.

Never authorize solely from client-provided role claims.

---

## 4. Transport & Headers

| Control | Implementation |
|---------|----------------|
| TLS | Terminated at CDN/Nginx |
| Helmet | CSP, HSTS, X-Frame-Options, nosniff |
| CSRF | SameSite cookies + double-submit for cookie-based mutations if needed |
| CORS | Explicit allowlist of web origins |
| Cookies | `HttpOnly; Secure; SameSite=Lax` (Strict for sensitive admin) |

---

## 5. Input & Data Protection

- Zod / class-validator on all inputs
- Parameterized Prisma queries (no raw SQL unless `$queryRaw` with tagged params)
- Output encoding on web (React defaults)
- File MIME allowlist + size caps + content sniffing
- PII minimization in logs (mask email/tokens)

---

## 6. Secrets Management

| Secret | Storage |
|--------|---------|
| JWT keys | Env / KMS |
| DB / Redis URLs | Env |
| OpenAI / Stripe / S3 | Env / Secrets Manager |
| Never | Git, client bundles, logs |

`.env.example` documents keys; real `.env` is gitignored inside the project folder.

---

## 7. Audit & Compliance Hooks

Every sensitive action writes `audit_logs`:

- actor, workspace, action, resource, IP, user-agent, metadata, timestamp

Retention policy configurable; export for enterprise customers (Phase 2).

---

## 8. Rate Limiting Tiers

| Bucket | Limit (baseline) |
|--------|------------------|
| Auth login / IP | 10 / 15 min |
| Auth refresh / device | 30 / min |
| AI stream / workspace | Plan-based RPM + tokens/day |
| Upload / user | 20 / hour |
| Global API / IP | 100 / min |

---

## 9. Security Checklist (Launch Gate)

- [ ] Refresh rotation + reuse detection tested
- [ ] Workspace isolation tests (negative cases)
- [ ] Stripe webhook signature verified
- [ ] S3 buckets private; no public ACL
- [ ] Dependency scanning in CI
- [ ] Sentry PII scrubbing enabled
- [ ] Admin routes locked to platform role
- [ ] Production CSP reviewed

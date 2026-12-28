# Deployment Guide — AI Workspace Pro (Step 10)

---

## 1. Local full stack (Docker Compose)

From `ai/AI SaaS Workspace/`:

```bash
cp .env.production.example .env
# edit JWT secrets (and optional OPENAI_API_KEY)

# Infra only (dev with `pnpm dev`):
pnpm docker:up

# Full stack (api + worker + web + nginx):
pnpm docker:up:app
# → http://localhost  (HTTP_PORT, default 80)

# Seed once:
RUN_SEED=true pnpm docker:up:app

pnpm docker:down:app
```

Services:

| Service | Role | Port |
|---------|------|------|
| postgres | DB | 5432 (host) |
| redis | Cache / queues | 6379 (host) |
| api | NestJS | internal 4000 |
| worker | BullMQ consumer | — |
| web | Next.js standalone | internal 3000 |
| nginx | Edge reverse proxy | 80 |

API migrate runs on api container start (`prisma migrate deploy`). SSE and Socket.IO are proxy-tuned in `docker/nginx/default.conf`.

---

## 2. Images

```bash
# API (+ worker uses same image)
docker build -f docker/Dockerfile.api -t ai-workspace-api:local .

# Web (pass public URLs for build-time NEXT_PUBLIC_*)
docker build -f docker/Dockerfile.web \
  --build-arg NEXT_PUBLIC_APP_URL=https://app.example.com \
  --build-arg NEXT_PUBLIC_API_URL=https://app.example.com/api/v1 \
  --build-arg NEXT_PUBLIC_WS_URL=https://app.example.com \
  -t ai-workspace-web:local .
```

Worker command: `node dist/workers/main.js` (same image as API).

---

## 3. Recommended production topology

| Component | Suggested host |
|-----------|----------------|
| `web` | Vercel (or container behind CDN) |
| `api` + `worker` | Railway / Fly.io / ECS |
| Postgres | Neon / RDS / Railway |
| Redis | Upstash / ElastiCache |
| Files | S3 |
| Edge TLS | Cloudflare / platform load balancer |

### Vercel (web)

1. Root directory: `ai/AI SaaS Workspace/apps/web` (or monorepo with filter)
2. Install command: `pnpm install` from workspace root
3. Env: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_WS_URL`
4. Framework: Next.js (`output: 'standalone'` also supports container deploys)

### Railway / Fly (API)

1. Dockerfile: `docker/Dockerfile.api`
2. Start command default (`node dist/main.js`)
3. Add second service from same image with start `node dist/workers/main.js`
4. Set `DATABASE_URL`, `REDIS_URL`, JWT secrets, `APP_URL` (CORS origin = web URL)
5. Run migrations: entrypoint does `prisma migrate deploy` unless `SKIP_MIGRATE=true`

---

## 4. CI

`.github/workflows/ci.yml`:

- lint + typecheck
- unit tests
- **docker build** (api + web images, no push by default)

Optional: add a `deploy` workflow with registry push + Railway/Vercel deploy hooks when secrets are configured.

---

## 5. Health & ops checks

```bash
curl -s http://localhost/api/v1/health/live
curl -s http://localhost/api/v1/health/ready
curl -sI http://localhost/
```

Swagger (compose): `http://localhost/docs`

---

## 6. Security checklist before go-live

- [ ] Rotate `JWT_*` secrets (≥32 chars)
- [ ] Disable demo seed (`RUN_SEED=false`)
- [ ] Set real `APP_URL` / CORS origins
- [ ] Configure Stripe webhook endpoint + secret
- [ ] Lock down S3 bucket (private + presign only)
- [ ] Enable HTTPS at the edge
- [ ] Restrict Swagger in production if desired
- [ ] Set Sentry DSNs

---

## Files

| Path | Purpose |
|------|---------|
| `docker/Dockerfile.api` | API + worker image |
| `docker/Dockerfile.web` | Next.js standalone |
| `docker/docker-compose.yml` | Postgres + Redis |
| `docker/docker-compose.app.yml` | Full app overlay |
| `docker/nginx/default.conf` | Reverse proxy + SSE |
| `docker/scripts/entrypoint-api.sh` | Migrate then start |
| `.env.production.example` | Prod env template |
| `apps/server/src/workers/main.ts` | Worker bootstrap |

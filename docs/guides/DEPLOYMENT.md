# Deployment Guide — AI Workspace Pro (Step 10)

---

## 1. Local full stack (Docker Compose)

From `ai/AI SaaS Workspace/`:

```bash
cp .env.production.example .env
# set POSTGRES_PASSWORD and the JWT secrets (and optional OPENAI_API_KEY)

# Infra only (dev with `pnpm dev`):
pnpm docker:up

# Full stack (api + worker + web + nginx):
pnpm docker:up:app
# → http://localhost  (HTTP_PORT, default 80)

# Seed once:
RUN_SEED=true SEED_PASSWORD='<at least 12 characters>' pnpm docker:up:app

pnpm docker:down:app
```

`POSTGRES_PASSWORD` only applies when the database volume is first created. If the volume already exists, change the password in Postgres first: `ALTER USER postgres PASSWORD '<new password>';`

Services:

| Service | Role | Port |
|---------|------|------|
| postgres | DB | 5432 (this machine only) |
| redis | Cache / queues | 6379 (this machine only) |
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

`.github/workflows/ci.yml` runs on pull requests and on pushes to `main`:

- lint, typecheck, unit tests
- API and browser end-to-end tests with Postgres and Redis
- Docker builds of the api and web images (not pushed)

See [TESTING.md](./TESTING.md) to run the same checks locally.

---

## 5. External services

### File storage

With `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_S3_BUCKET` set, files go to S3 (or an
S3-compatible service, with `AWS_S3_ENDPOINT`). Without them they are stored on the API's disk in
`UPLOAD_DIR`; Compose keeps that in the `aiwp_uploads` volume. Disk storage works with **one** API
instance only, and hosts without a persistent disk lose the files on redeploy.

Browsers upload straight to the bucket, so it needs this CORS rule (use your web address):

```json
[
  {
    "AllowedOrigins": ["https://app.example.com"],
    "AllowedMethods": ["PUT", "GET"],
    "AllowedHeaders": ["Content-Type"]
  }
]
```

The access key needs `s3:PutObject`, `s3:GetObject`, and `s3:DeleteObject` on the bucket's objects,
and `s3:ListBucket` on the bucket (without it S3 answers 403 instead of 404 for a missing file).

### Stripe

Set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_PRO`, and `STRIPE_PRICE_ENTERPRISE`,
then point a webhook at `https://<your-host>/api/v1/webhooks/stripe` with these events:

- `checkout.session.completed`
- `customer.subscription.updated`, `customer.subscription.deleted`
- `invoice.created`, `invoice.updated`, `invoice.finalized`, `invoice.paid`,
  `invoice.payment_failed`, `invoice.voided`, `invoice.marked_uncollectible`

### Email

Set `RESEND_API_KEY` and `EMAIL_FROM`. Without a key no email is sent; the person who invites a
member gets a link to share instead.

---

## 6. Health & ops checks

```bash
curl -s http://localhost/api/v1/health/live
curl -s http://localhost/api/v1/health/ready
curl -sI http://localhost/
```

Swagger (compose): `http://localhost/docs`

---

## 7. Security checklist before go-live

- [ ] Rotate `JWT_*` secrets (≥32 chars)
- [ ] Disable demo seed (`RUN_SEED=false`)
- [ ] Set real `APP_URL` / CORS origins
- [ ] Configure Stripe webhook endpoint + secret
- [ ] Keep the S3 bucket private and add its CORS rule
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

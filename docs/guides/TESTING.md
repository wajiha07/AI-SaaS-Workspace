# Testing

| Command | What it runs | Needs |
|---|---|---|
| `pnpm lint`, `pnpm typecheck` | ESLint, TypeScript | nothing |
| `pnpm test` | API unit tests | nothing |
| `pnpm test:e2e` | API tests against a real database, then browser tests | Postgres, Redis, `E2E_DATABASE_URL` |

CI (`.github/workflows/ci.yml`) runs all of these and builds both Docker images.

## End-to-end tests

They create users and workspaces, so they use a separate database and refuse to start without
`E2E_DATABASE_URL`. They never read `.env`, and no OpenAI, Stripe, S3, or email account is used.

```bash
export E2E_DATABASE_URL="postgresql://postgres:postgres@localhost:5432/ai_workspace_e2e?schema=public"

createdb -h localhost -U postgres ai_workspace_e2e
DATABASE_URL="$E2E_DATABASE_URL" pnpm --filter @ai-workspace/server db:migrate:deploy
pnpm --filter @ai-workspace/web exec playwright install chromium

pnpm test:e2e
```

- To use an installed Chrome instead of downloading Chromium, set `PLAYWRIGHT_CHANNEL=chrome`.
- The browser tests start their own API on port 4100 and web app on port 3102.
- **Stop `pnpm dev` first.** The browser tests run `next build`, which writes to the same `.next`
  folder as the dev server.
- To run one side only: `pnpm turbo run test:e2e --filter=@ai-workspace/server` (or `web`).

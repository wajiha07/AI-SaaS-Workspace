import { defineConfig, devices } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// These tests write to the database, so it has to be named explicitly.
const databaseUrl = process.env.E2E_DATABASE_URL;
if (!databaseUrl) {
  throw new Error(
    'Set E2E_DATABASE_URL to a disposable, migrated database (see docs/guides/TESTING.md)',
  );
}

const WEB = 'http://localhost:3102';
const API = 'http://localhost:4100';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  forbidOnly: Boolean(process.env.CI),
  // `github` puts failures on the run's summary page, readable without downloading the report.
  reporter: process.env.CI ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: WEB,
    trace: 'retain-on-failure',
    // PLAYWRIGHT_CHANNEL=chrome uses the installed Chrome instead of a downloaded Chromium.
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  },
  webServer: [
    {
      command: 'node dist/main.js',
      cwd: '../server',
      url: `${API}/api/v1/health/ready`,
      env: {
        SKIP_DOTENV: 'true',
        NODE_ENV: 'test',
        PORT: '4100',
        APP_URL: WEB,
        DATABASE_URL: databaseUrl,
        REDIS_URL: process.env.E2E_REDIS_URL ?? 'redis://localhost:6379',
        JWT_ACCESS_SECRET: 'e2e-access-secret-at-least-32-characters',
        JWT_REFRESH_SECRET: 'e2e-refresh-secret-at-least-32-character',
        UPLOAD_DIR: join(tmpdir(), 'awp-web-e2e'),
        // Blank, not missing: Prisma loads apps/server/.env for variables that are unset.
        OPENAI_API_KEY: '',
        RESEND_API_KEY: '',
        STRIPE_SECRET_KEY: '',
        AWS_ACCESS_KEY_ID: '',
        AWS_SECRET_ACCESS_KEY: '',
        GOOGLE_CLIENT_ID: '',
        GITHUB_CLIENT_ID: '',
      },
    },
    {
      // The API address is compiled into the bundle, so this needs its own build.
      command: 'pnpm exec next build && pnpm exec next start --port 3102',
      url: WEB,
      timeout: 240_000,
      env: {
        NEXT_PUBLIC_APP_URL: WEB,
        NEXT_PUBLIC_API_URL: `${API}/api/v1`,
        NEXT_PUBLIC_WS_URL: API,
      },
    },
  ],
});

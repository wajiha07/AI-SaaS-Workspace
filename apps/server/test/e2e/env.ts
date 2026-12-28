import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * These tests write to the database, so they only run against one named
 * explicitly, never the DATABASE_URL a developer uses day to day.
 */
const url = process.env.E2E_DATABASE_URL;
if (!url) {
  throw new Error(
    'Set E2E_DATABASE_URL to a disposable, migrated database (see docs/guides/TESTING.md)',
  );
}

Object.assign(process.env, {
  SKIP_DOTENV: 'true',
  NODE_ENV: 'test',
  DATABASE_URL: url,
  JWT_ACCESS_SECRET: 'e2e-access-secret-at-least-32-characters',
  JWT_REFRESH_SECRET: 'e2e-refresh-secret-at-least-32-character',
  BCRYPT_ROUNDS: '4',
  APP_URL: 'http://localhost:3002',
  UPLOAD_DIR: mkdtempSync(join(tmpdir(), 'awp-e2e-')),
  STRIPE_SECRET_KEY: 'sk_test_unused',
  STRIPE_WEBHOOK_SECRET: 'whsec_e2e',
  STRIPE_PRICE_PRO: 'price_pro',
  STRIPE_PRICE_ENTERPRISE: 'price_ent',
});
// Prisma loads apps/server/.env by itself but only fills in unset variables, so
// blank these instead of deleting them.
for (const key of [
  'OPENAI_API_KEY',
  'RESEND_API_KEY',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'GOOGLE_CLIENT_ID',
  'GITHUB_CLIENT_ID',
]) {
  process.env[key] = '';
}

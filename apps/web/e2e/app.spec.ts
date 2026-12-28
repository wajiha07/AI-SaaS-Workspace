import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { authenticator } from 'otplib';

const PASSWORD = 'Password123!';
const newEmail = (name: string) => `${name}-${randomUUID()}@example.com`;
const switcher = (page: Page) => page.getByRole('button', { name: 'Switch workspace' });

async function fillRegistration(page: Page, name: string, email: string) {
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Get started' }).click();
}

async function register(page: Page, name: string) {
  const email = newEmail(name.toLowerCase());
  await page.goto('/register');
  await fillRegistration(page, name, email);
  await expect(page).toHaveURL(/\/dashboard$/);
  return email;
}

test('a new user gets a workspace and can upload, open, and delete a document', async ({ page }) => {
  await register(page, 'Uma');
  await expect(switcher(page)).toContainText("Uma's Workspace");

  await page.goto('/documents');
  await expect(page.getByText('No documents yet.')).toBeVisible();
  await page.getByLabel('Upload document').setInputFiles({
    name: 'plan.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('The launch is planned for the first week of March.'),
  });
  const row = page.getByRole('link', { name: /plan\.txt/ });
  await expect(row).toContainText('READY');

  await row.click();
  await expect(page).toHaveURL(/\/documents\/.+/);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /download/i }).click();
  expect((await download).suggestedFilename()).toBe('plan.txt');

  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: /delete/i }).click();
  await expect(page).toHaveURL(/\/documents$/);
  await expect(page.getByText('No documents yet.')).toBeVisible();
});

test('an invited person joins from the link and can switch workspaces', async ({
  page,
  browser,
}) => {
  await register(page, 'Olga');
  const invited = newEmail('ivan');
  await page.goto('/settings/workspace');
  await page.getByLabel('Email to invite').fill(invited);
  await page.getByRole('button', { name: 'Invite', exact: true }).click();
  const link = await page.getByLabel('Invite link').inputValue();

  const context = await browser.newContext();
  const guest = await context.newPage();
  await guest.goto(link);
  await guest.getByRole('link', { name: 'Create account' }).click();
  await fillRegistration(guest, 'Ivan', invited);
  await guest.getByRole('button', { name: 'Accept invite' }).click();
  await expect(guest).toHaveURL(/\/dashboard$/);
  await expect(switcher(guest)).toContainText("Olga's Workspace");

  await switcher(guest).click();
  await guest.getByRole('button', { name: "Ivan's Workspace" }).click();
  await expect(switcher(guest)).toContainText("Ivan's Workspace");
  await context.close();

  await page.goto('/notifications');
  await expect(page.getByText(`${invited} joined Olga's Workspace`)).toBeVisible();
});

test('two-factor sign-in, and ?next= cannot leave the site', async ({ page }) => {
  const email = await register(page, 'Tara');
  await page.goto('/settings/security');
  await page.getByRole('button', { name: 'Set up' }).click();
  const secret = await page.locator('code').innerText();
  await page.getByLabel('Authentication code').fill(authenticator.generate(secret));
  await page.getByRole('button', { name: 'Turn on' }).click();
  await expect(page.getByRole('button', { name: 'Turn off' })).toBeVisible();

  await page.getByRole('button', { name: 'Sign out everywhere' }).click();
  await expect(page).toHaveURL(/\/login/);

  await page.goto('/login?next=/.//example.com');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('Authentication code').fill(authenticator.generate(secret));
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page).toHaveURL('/dashboard');
});

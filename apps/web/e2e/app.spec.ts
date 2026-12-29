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
  await expect(row).toContainText('Ready');

  await row.click();
  await expect(page).toHaveURL(/\/documents\/.+/);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /download/i }).click();
  expect((await download).suggestedFilename()).toBe('plan.txt');

  await page.getByPlaceholder('What are the key risks?').fill('When is the launch?');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await page.getByText('Related passages').click();
  await expect(page.getByRole('listitem').filter({ hasText: 'first week of March' })).toBeVisible();

  const documentUrl = page.url();
  await page.goto('/ask');
  await page.getByLabel('Question').fill('When is the launch?');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(page.getByRole('link', { name: /\[1\] plan\.txt.*first week of March/ })).toBeVisible();

  await page.goto(documentUrl);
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

  await page.goto('/projects');
  await page.getByLabel('New project name').fill('Launch');
  await page.getByRole('button', { name: 'Create' }).click();
  await page.getByRole('link', { name: /Launch/ }).click();
  await page.getByLabel('Task title').fill('Pricing');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Pricing' }).click();
  const details = page.getByRole('complementary', { name: 'Task details' });
  await details.getByLabel('Comment').pressSequentially('Hi @iv');
  await details.getByRole('listbox', { name: 'People' }).getByRole('option', { name: /Ivan/ }).click();
  await expect(details.getByLabel('Comment')).toHaveValue('Hi @Ivan ');
  await details.getByLabel('Comment').pressSequentially('please check');
  await details.getByRole('button', { name: 'Comment', exact: true }).click();
  await expect(details.getByText('please check')).toBeVisible();

  await page.goto('/messages');
  await page.getByLabel('New channel name').fill('general');
  await page.getByRole('button', { name: 'Create channel' }).click();
  const box = page.getByLabel('Message', { exact: true });
  await expect(box).toBeEnabled();
  await box.pressSequentially('Welcome @Iv');
  await expect(page.getByRole('option', { name: /Ivan/ })).toBeVisible();
  await box.press('Enter');
  await expect(box).toHaveValue('Welcome @Ivan ');
  await box.press('Enter');
  await expect(box).toHaveValue('');

  // Opening a notification switches to its workspace and shows the task or channel.
  await guest.goto('/notifications');
  await guest.getByRole('button', { name: /Olga mentioned you on “Pricing”/ }).click();
  await expect(guest.getByRole('complementary', { name: 'Task details' })).toContainText('Hi @Ivan please check');
  await expect(switcher(guest)).toContainText("Olga's Workspace");
  await guest.goto('/notifications');
  await guest.getByRole('button', { name: /Olga mentioned you in #general/ }).click();
  await expect(guest.getByRole('heading', { name: '#general' })).toBeVisible();
  await expect(guest.getByText('Welcome @Ivan')).toBeVisible();
  await context.close();

  await page.goto('/notifications');
  await expect(page.getByText(`${invited} joined Olga's Workspace`)).toBeVisible();

  await page.goto('/settings/workspace');
  await expect(page.getByLabel('Role of Olga')).toHaveCount(0);
  const saved = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.ok());
  await page.getByLabel('Role of Ivan').selectOption('GUEST');
  await saved;
  await page.reload();
  await expect(page.getByLabel('Role of Ivan')).toHaveValue('GUEST');
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Remove Ivan' }).click();
  await expect(page.getByLabel('Role of Ivan')).toHaveCount(0);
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
  // A production build must not offer the demo account.
  await expect(page.getByLabel('Password')).toHaveValue('');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('Authentication code').fill(authenticator.generate(secret));
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page).toHaveURL('/dashboard');
});

test('a task can be dragged to another column and edited', async ({ page }) => {
  await register(page, 'Bo');
  await page.goto('/projects');
  await page.getByLabel('New project name').fill('Launch');
  await page.getByRole('button', { name: 'Create' }).click();
  await page.getByRole('link', { name: /Launch/ }).click();

  await page.getByLabel('Task title').fill('Finalize pricing');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const column = (name: string) => page.getByRole('region', { name, exact: true });
  const card = (name: string) => column(name).getByRole('button', { name: /Finalize pricing/ });
  await card('To do').dragTo(column('Done'));
  await expect(card('Done')).toBeVisible();
  await expect(card('To do')).toHaveCount(0);

  await card('Done').click();
  const saved = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.ok());
  await page.getByLabel('Priority').selectOption('HIGH');
  await saved;

  await page.reload();
  await expect(card('Done')).toContainText('High');
});

test('tasks and projects can be edited, archived, and deleted', async ({ page }) => {
  await register(page, 'Ed');
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto('/projects');
  await page.getByLabel('New project name').fill('Launhc');
  await page.getByRole('button', { name: 'Create' }).click();
  await page.getByRole('link', { name: /Launhc/ }).click();

  await page.getByLabel('Task title').fill('Drfat');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Drfat' }).click();
  const details = page.getByRole('complementary', { name: 'Task details' });
  await details.getByLabel('Title').fill('Draft');
  await details.getByLabel('Description').fill('First version');
  await details.getByLabel('Due date').fill('2030-03-09');
  await details.getByRole('button', { name: 'Save changes' }).click();
  await expect(details.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
  await details.getByLabel('Status').selectOption('BACKLOG');
  const backlog = page.getByRole('region', { name: 'Backlog' });
  await expect(backlog.getByRole('button', { name: /Draft/ })).toContainText('Mar 9');

  await page.reload();
  await backlog.getByRole('button', { name: /Draft/ }).click();
  await expect(details.getByLabel('Description')).toHaveValue('First version');
  await details.getByRole('button', { name: 'Delete task' }).click();
  await expect(details).toHaveCount(0);
  await expect(page.getByText('Draft')).toHaveCount(0);

  const settings = page.getByRole('form', { name: 'Project settings' });
  await page.getByRole('button', { name: 'Edit project' }).click();
  await settings.getByLabel('Project name').fill('Launch');
  await settings.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Launch' })).toBeVisible();

  await page.getByRole('button', { name: 'Edit project' }).click();
  await settings.getByRole('button', { name: 'Archive' }).click();
  await expect(settings.getByRole('button', { name: 'Restore' })).toBeVisible();
  await page.goto('/projects');
  await expect(page.getByText('Archived (1)')).toBeVisible();
  await page.getByText('Archived (1)').click();
  await page.getByRole('link', { name: /Launch/ }).click();
  await page.getByRole('button', { name: 'Edit project' }).click();
  await settings.getByRole('button', { name: 'Delete project' }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByText('No projects yet')).toBeVisible();
});

test('on a phone the menu opens as a drawer and signs out from the account menu', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await register(page, 'Mia');
  await expect(page.getByRole('link', { name: 'Projects', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole('dialog', { name: 'Menu' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('button', { name: 'Account menu' }).last().click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

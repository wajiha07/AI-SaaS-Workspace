import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { authenticator } from 'otplib';
import { io, type Socket } from 'socket.io-client';
import Stripe from 'stripe';
import { AppModule } from '../../src/app.module';
import { WorkspaceContextService } from '../../src/modules/ai-chat/application/workspace-context.service';
import { NotificationsService } from '../../src/modules/notifications/application/notifications.service';
import { TaskRemindersService } from '../../src/modules/projects/application/task-reminders.service';
import { configureApp } from '../../src/app.setup';
import { PrismaService } from '../../src/prisma/prisma.service';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type User = { id: string; email: string; token: string; cookie: string };

let app: INestApplication;
let prisma: PrismaService;
let base: string;

async function call(method: string, path: string, body?: unknown, token?: string) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json: Json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not JSON (SSE, 204) */
  }
  return { status: res.status, json, text, headers: res.headers };
}

/** Straight to the database: the register endpoint is rate limited. */
async function createUser(name: string): Promise<User> {
  const bcrypt = await import('bcrypt');
  const email = `${name.replace(/[^a-z]/gi, '')}-${randomUUID()}@example.com`;
  const user = await prisma.user.create({
    data: { email, name, passwordHash: await bcrypt.hash('Password123!', 4) },
  });
  const { JwtService } = await import('@nestjs/jwt');
  const token = await new JwtService().signAsync(
    { sub: user.id, email },
    { secret: process.env.JWT_ACCESS_SECRET, expiresIn: '15m' },
  );
  return { id: user.id, email, token, cookie: '' };
}

async function createWorkspace(owner: User) {
  const res = await call('POST', '/workspaces', { name: 'E2E' }, owner.token);
  expect(res.status).toBe(201);
  return res.json.id as string;
}

async function join(workspaceId: string, owner: User, member: User, role = 'MEMBER') {
  const invite = await call(
    'POST',
    `/workspaces/${workspaceId}/invites`,
    { email: member.email, role },
    owner.token,
  );
  expect(invite.status).toBe(201);
  const token = new URL(invite.json.inviteUrl).searchParams.get('token');
  return call('POST', '/workspaces/invites/accept', { token }, member.token);
}

async function notificationsFor(user: User): Promise<Json[]> {
  return (await call('GET', '/notifications', undefined, user.token)).json.items;
}

/** Task and comment notifications are sent after the response. */
async function waitForNotification(user: User, type: string) {
  for (let i = 0; i < 40; i++) {
    const found = (await notificationsFor(user)).find((n) => n.type === type);
    if (found) return found;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`No ${type} notification arrived`);
}

async function upload(workspaceId: string, token: string, file: Buffer, mimeType: string, fileName: string) {
  const presign = await call(
    'POST',
    `/workspaces/${workspaceId}/documents/presign`,
    { fileName, mimeType, sizeBytes: file.length },
    token,
  );
  expect(presign.status).toBe(201);
  const put = await fetch(`${base}${presign.json.uploadUrl}`, {
    method: 'PUT',
    headers: presign.json.headers,
    body: new Uint8Array(file),
  });
  expect(put.status).toBe(204);
  return call(
    'POST',
    `/workspaces/${workspaceId}/documents/confirm`,
    { storageKey: presign.json.storageKey, title: fileName, fileName, mimeType },
    token,
  );
}

beforeAll(async () => {
  app = await NestFactory.create(AppModule, { rawBody: true, logger: ['error'] });
  configureApp(app);
  await app.listen(0);
  base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api/v1`;
  prisma = app.get(PrismaService);
});

afterAll(async () => {
  await app?.close();
  rmSync(process.env.UPLOAD_DIR!, { recursive: true, force: true });
});

describe('auth', () => {
  it('registers, refreshes from the cookie, and marks the current session', async () => {
    const email = `reg-${randomUUID()}@example.com`;
    const reg = await call('POST', '/auth/register', { name: 'Reg', email, password: 'Password123!' });
    expect(reg.status).toBe(201);
    const cookie = reg.headers.get('set-cookie')!.split(';')[0]!;

    const refresh = await fetch(`${base}/auth/refresh`, {
      method: 'POST',
      headers: { cookie, 'Content-Type': 'application/json' },
      body: '{}',
    });
    expect(refresh.status).toBe(201);
    const next = refresh.headers.get('set-cookie')!.split(';')[0]!;
    const { accessToken } = (await refresh.json()) as Json;

    const sessions = (await fetch(`${base}/auth/sessions`, {
      headers: { cookie: next, Authorization: `Bearer ${accessToken}` },
    }).then((r) => r.json())) as Json[];
    expect(sessions.map((s) => s.current)).toEqual([true]);
  });

  it('requires the 2FA code, and the challenge token is not an access token', async () => {
    const user = await createUser('twofa');
    const setup = await call('POST', '/auth/2fa/setup', undefined, user.token);
    const code = (secondsAgo = 0) =>
      authenticator.clone({ epoch: Date.now() - secondsAgo * 1000 }).generate(setup.json.secret);
    const enable = (value: string) => call('POST', '/auth/2fa/enable', { code: value }, user.token);
    expect((await enable(code(90))).status).toBe(401);
    // A code that has just expired is still good.
    expect((await enable(code(30))).status).toBe(201);
    // Running setup again must not switch 2FA off.
    expect((await call('POST', '/auth/2fa/setup', undefined, user.token)).status).toBe(400);

    const login = await call('POST', '/auth/login', { email: user.email, password: 'Password123!' });
    expect(login.json.requires2fa).toBe(true);
    expect((await call('GET', '/auth/me', undefined, login.json.challengeToken)).status).toBe(401);
    const done = await call('POST', '/auth/2fa/challenge', {
      challengeToken: login.json.challengeToken,
      code: code(),
    });
    expect(done.json.accessToken).toBeTruthy();
  });

  it('locks an account after ten wrong passwords, whatever address they come from', async () => {
    const user = await createUser('target');
    let address = 0;
    const post = async (path: string, body: unknown) => {
      const res = await fetch(`${base}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': `203.0.113.${++address}`,
        },
        body: JSON.stringify(body),
      });
      return { status: res.status, json: (await res.json()) as Json };
    };
    const login = (email: string, password: string) => post('/auth/login', { email, password });

    // At once, so that counting has to be atomic.
    const guesses = await Promise.all(
      Array.from({ length: 12 }, () => login(user.email, 'Wrong-password1')),
    );
    expect(guesses.filter((r) => r.status === 401)).toHaveLength(10);
    expect(guesses.filter((r) => r.status === 429)).toHaveLength(2);
    expect((await login(user.email.toUpperCase(), 'Password123!')).status).toBe(429);

    const other = await createUser('bystander');
    expect((await login(other.email, 'Password123!')).status).toBe(201);

    const forgot = await post('/auth/forgot-password', { email: user.email });
    const reset = await post('/auth/reset-password', {
      token: forgot.json.devToken,
      password: 'New-password1',
    });
    expect(reset.status).toBeLessThan(300);
    expect((await login(user.email, 'New-password1')).status).toBe(201);
  });

  it('limits 2FA guesses on one account', async () => {
    const user = await createUser('totp-target');
    const setup = await call('POST', '/auth/2fa/setup', {}, user.token);
    const secret = setup.json.secret as string;
    await call('POST', '/auth/2fa/enable', { code: authenticator.generate(secret) }, user.token);
    const wrong = authenticator.generate(secret) === '000000' ? '111111' : '000000';

    for (let i = 0; i < 10; i++) {
      expect((await call('POST', '/auth/2fa/disable', { code: wrong }, user.token)).status).toBe(401);
    }
    const right = await call(
      'POST',
      '/auth/2fa/disable',
      { code: authenticator.generate(secret) },
      user.token,
    );
    expect(right.status).toBe(429);
  });

  it('verifies an email once', async () => {
    const user = await createUser('verify');
    const sent = await call('POST', '/auth/verify-email/send', undefined, user.token);
    const token = sent.json.devToken;
    expect((await call('POST', '/auth/verify-email', { token })).status).toBe(201);
    expect((await call('GET', '/auth/me', undefined, user.token)).json.emailVerified).toBe(true);
    expect((await call('POST', '/auth/verify-email', { token })).status).toBe(400);
  });

  it('reports which OAuth providers are configured', async () => {
    expect((await call('GET', '/auth/providers')).json).toEqual({ google: false, github: false });
  });
});

describe('workspaces', () => {
  it('invites, notifies both sides, and enforces the FREE member limit', async () => {
    const [owner, a, b, c] = await Promise.all(['owner', 'a', 'b', 'c'].map(createUser));
    const ws = await createWorkspace(owner!);

    expect((await join(ws, owner!, a!)).json.role).toBe('MEMBER');
    expect((await notificationsFor(a!))[0]).toMatchObject({ type: 'INVITE' });
    expect((await notificationsFor(owner!))[0].title).toContain(a!.email);

    expect((await join(ws, owner!, b!)).status).toBe(201);
    const fourth = await call('POST', `/workspaces/${ws}/invites`, { email: c!.email, role: 'MEMBER' }, owner!.token);
    expect(fourth.status).toBe(403);
    expect(fourth.json.detail).toContain('3 members');
  });

  it('keeps an invite bound to its email and to the latest link', async () => {
    const [owner, invitee, other] = await Promise.all(['owner', 'invitee', 'other'].map(createUser));
    const ws = await createWorkspace(owner!);
    const send = () =>
      call('POST', `/workspaces/${ws}/invites`, { email: invitee!.email, role: 'MEMBER' }, owner!.token);
    const tokenOf = (r: Json) => new URL(r.json.inviteUrl).searchParams.get('token');
    const first = tokenOf(await send());
    const second = tokenOf(await send());
    const accept = (token: string | null, user: User) =>
      call('POST', '/workspaces/invites/accept', { token }, user.token);
    expect((await accept(first, invitee!)).status).toBe(404);
    expect((await accept(second, other!)).status).toBe(403);
    expect((await accept(second, invitee!)).status).toBe(201);
  });

  it('limits FREE users to one workspace and five projects', async () => {
    const owner = await createUser('limits');
    const ws = await createWorkspace(owner);
    expect((await call('POST', '/workspaces', { name: 'Second' }, owner.token)).status).toBe(403);
    for (let i = 0; i < 5; i++) {
      expect((await call('POST', `/workspaces/${ws}/projects`, { name: `P${i}` }, owner.token)).status).toBe(201);
    }
    expect((await call('POST', `/workspaces/${ws}/projects`, { name: 'P6' }, owner.token)).status).toBe(403);
  });
});

describe('tasks', () => {
  it('notifies the assignee and commenters, and rejects outsiders', async () => {
    const [owner, member, outsider] = await Promise.all(['owner', 'member', 'outsider'].map(createUser));
    const ws = await createWorkspace(owner!);
    await join(ws, owner!, member!);
    const project = await call('POST', `/workspaces/${ws}/projects`, { name: 'P' }, owner!.token);
    const task = await call('POST', `/workspaces/${ws}/projects/${project.json.id}/tasks`, { title: 'Ship' }, owner!.token);
    const url = `/workspaces/${ws}/tasks/${task.json.id}`;

    expect((await call('PATCH', url, { assigneeId: outsider!.id }, owner!.token)).status).toBe(400);
    expect((await call('PATCH', url, { assigneeId: member!.id }, owner!.token)).status).toBe(200);
    expect(await waitForNotification(member!, 'TASK')).toMatchObject({
      data: { href: `/projects/${project.json.id}?task=${task.json.id}` },
    });

    await call('POST', `${url}/comments`, { body: 'Done soon' }, member!.token);
    expect((await waitForNotification(owner!, 'COMMENT')).body).toBe('Done soon');
  });
});

describe('mentions and reminders', () => {
  it('notifies only the people mentioned who can see the text', async () => {
    const [ann, annLee, bo, stranger] = await Promise.all(['Ann', 'Ann Lee', 'বর্ষা', 'Stranger'].map(createUser));
    const ws = await createWorkspace(ann!);
    for (const user of [annLee!, bo!]) await join(ws, ann!, user);
    const at = `/workspaces/${ws}`;
    const post = async (path: string, body: object, user: User) =>
      (await call('POST', `${at}${path}`, body, user.token)).json;
    const mentions = async (user: User) =>
      (await notificationsFor(user)).filter((n) => n.type === 'MENTION').map((n) => n.title);

    const project = await post('/projects', { name: 'P' }, ann!);
    const task = await post(`/projects/${project.id}/tasks`, { title: 'Ship', assigneeId: annLee!.id }, ann!);
    await post(`/tasks/${task.id}/comments`, { body: '@ann lee and @Stranger, see x@বর্ষা.com' }, ann!);
    expect(await waitForNotification(annLee!, 'MENTION')).toMatchObject({
      title: 'Ann mentioned you on “Ship”',
      data: { href: `/projects/${project.id}?task=${task.id}` },
    });
    // A mention replaces the ordinary comment notification.
    expect((await notificationsFor(annLee!)).some((n) => n.type === 'COMMENT')).toBe(false);

    const open = await post('/channels', { name: 'open' }, ann!);
    const hidden = await post('/channels', { name: 'hidden', isPrivate: true }, ann!);
    await post(`/channels/${hidden.id}/messages`, { body: '@বর্ষা secret' }, ann!);
    await post(`/channels/${open.id}/messages`, { body: 'হাই @বর্ষা, @Ann' }, ann!);
    await waitForNotification(bo!, 'MENTION');
    expect(await mentions(bo!)).toEqual(['Ann mentioned you in #open']);
    expect(await mentions(ann!)).toEqual([]);
    expect(await mentions(stranger!)).toEqual([]);
  });

  it('reminds once per due date', async () => {
    const [owner, member] = await Promise.all(['planner', 'doer'].map(createUser));
    const ws = await createWorkspace(owner!);
    await join(ws, owner!, member!);
    const at = `/workspaces/${ws}`;
    const project = (await call('POST', `${at}/projects`, { name: 'Launch' }, owner!.token)).json.id;
    const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();
    const add = async (title: string, dueAt: string, extra: object = {}) =>
      (await call('POST', `${at}/projects/${project}/tasks`, { title, dueAt, ...extra }, owner!.token)).json.id as string;
    const soon = await add('Soon', hours(20), { assigneeId: member!.id });
    await add('Mine', hours(20));
    await add('Later', hours(60));
    await add('Finished', hours(20), { status: 'DONE' });
    const reminders = app.get(TaskRemindersService);
    const age = () =>
      prisma.task.updateMany({ where: { workspaceId: ws }, data: { updatedAt: hours(-2) } });
    const titles = async (user: User) =>
      (await notificationsFor(user)).map((n) => n.title).filter((t) => t.endsWith('due soon'));

    await reminders.sendDue();
    expect(await titles(member!)).toEqual([]); // just created
    await age();
    // Two API instances at once.
    const other = new TaskRemindersService(prisma, app.get(NotificationsService));
    await Promise.all([reminders.sendDue(), other.sendDue()]);
    await reminders.sendDue();
    expect(await titles(member!)).toEqual(['“Soon” is due soon']);
    expect(await titles(owner!)).toEqual(['“Mine” is due soon']);

    await call('PATCH', `${at}/tasks/${soon}`, { title: 'Sooner' }, owner!.token);
    await age();
    await reminders.sendDue();
    expect(await titles(member!)).toHaveLength(1);
    await call('PATCH', `${at}/tasks/${soon}`, { dueAt: hours(22) }, owner!.token);
    await age();
    await reminders.sendDue();
    expect(await titles(member!)).toEqual(['“Sooner” is due soon', '“Soon” is due soon']);
  });
});

describe('projects', () => {
  it('hides the tasks of deleted and archived projects', async () => {
    const owner = await createUser('cleaner');
    const ws = await createWorkspace(owner);
    const at = `/workspaces/${ws}`;
    const api = (method: string, path: string, body?: unknown) => call(method, `${at}${path}`, body, owner.token);
    const add = async (name: string) => {
      const project = (await api('POST', '/projects', { name })).json.id as string;
      const task = await api('POST', `/projects/${project}/tasks`, { title: `Task in ${name}`, dueAt: '2030-05-05', assigneeId: owner.id });
      return { project, task: task.json.id as string };
    };
    const kept = await add('Kept');
    const archived = await add('Archived');
    const deleted = await add('Deleted');
    expect((await api('PATCH', `/projects/${archived.project}`, { isArchived: true })).status).toBe(200);
    expect((await api('DELETE', `/projects/${deleted.project}`)).status).toBe(200);

    const calendar = await api('GET', '/calendar/tasks?from=2030-05-01T00:00:00Z&to=2030-05-31T00:00:00Z');
    expect(calendar.json.map((t: Json) => t.id)).toEqual([kept.task]);
    const dashboard = (await api('GET', '/dashboard')).json;
    expect(dashboard.counts).toMatchObject({ projects: 1, tasks: 1, openTasks: 1 });
    expect(dashboard.myTasks).toHaveLength(1);
    // An archived project can still be found.
    const found = (await api('GET', '/search?q=Task in')).json.tasks.map((t: Json) => t.id);
    expect(found.sort()).toEqual([kept.task, archived.task].sort());
    expect((await api('PATCH', `/tasks/${deleted.task}`, { title: 'x' })).status).toBe(404);

    expect((await api('DELETE', `/tasks/${kept.task}`)).status).toBe(200);
    const list = (await api('GET', '/projects')).json;
    expect(list.find((p: Json) => p.id === kept.project)._count.tasks).toBe(0);
  });

  it('rejects labels and sprints from elsewhere', async () => {
    const [owner, other] = await Promise.all(['labels', 'elsewhere'].map(createUser));
    const setup = async (user: User) => {
      const at = `/workspaces/${await createWorkspace(user)}`;
      const project = (await call('POST', `${at}/projects`, { name: 'P' }, user.token)).json.id;
      const task = (await call('POST', `${at}/projects/${project}/tasks`, { title: 'T' }, user.token)).json.id;
      const label = (await call('POST', `${at}/labels`, { name: 'Private name', projectId: project }, user.token)).json.id;
      const sprint = (await call('POST', `${at}/projects/${project}/sprints`, { name: 'S' }, user.token)).json.id;
      return { at, task, label, sprint };
    };
    const mine = await setup(owner!);
    const theirs = await setup(other!);
    const labels = (id: string) => call('POST', `${mine.at}/tasks/${mine.task}/labels`, { labelIds: [id] }, owner!.token);
    const sprint = (sprintId: string) => call('PATCH', `${mine.at}/tasks/${mine.task}`, { sprintId }, owner!.token);
    expect((await labels(theirs.label)).status).toBe(404);
    expect((await sprint(theirs.sprint)).status).toBe(404);
    expect((await labels(mine.label)).status).toBe(201);
    expect((await sprint(mine.sprint)).status).toBe(200);
  });
});

describe('members', () => {
  it('shows who is online, and cuts off someone who is removed', async () => {
    const [owner, member] = await Promise.all(['boss', 'leaver'].map(createUser));
    const ws = await createWorkspace(owner!);
    await join(ws, owner!, member!);
    const project = (await call('POST', `/workspaces/${ws}/projects`, { name: 'P' }, owner!.token)).json.id;
    const tasks = `/workspaces/${ws}/projects/${project}/tasks`;
    const task = (await call('POST', tasks, { title: 'Theirs', assigneeId: member!.id }, owner!.token)).json.id;

    const sockets: Socket[] = [];
    const connect = async (user: User) => {
      const socket = io(`${new URL(base).origin}/realtime`, { auth: { token: user.token }, transports: ['websocket'] });
      sockets.push(socket);
      const joined = await socket.timeout(5000).emitWithAck('workspace:join', { workspaceId: ws });
      await socket.timeout(5000).emitWithAck('project:join', { projectId: project });
      return { socket, joined };
    };
    try {
      const first = await connect(owner!);
      expect(first.joined.online).toHaveLength(1);
      const second = await connect(member!);
      expect(second.joined.online.map((u: Json) => u.userId).sort()).toEqual([owner!.id, member!.id].sort());

      const seen: string[] = [];
      second.socket.onAny((event) => seen.push(event));
      const left = new Promise<Json>((resolve) => first.socket.once('presence:leave', resolve));
      const removed = await call('DELETE', `/workspaces/${ws}/members/${member!.id}`, undefined, owner!.token);
      expect(removed.status).toBe(200);
      expect((await left).userId).toBe(member!.id);

      const ownerSaw = new Promise((resolve) => first.socket.once('task:created', resolve));
      await call('POST', tasks, { title: 'After' }, owner!.token);
      await ownerSaw;
      await second.socket.timeout(5000).emitWithAck('presence:ping', {});
      expect(seen).toEqual([]);
      const board = await call('GET', tasks, undefined, owner!.token);
      expect(board.json.find((t: Json) => t.id === task).assignee).toBeNull();
      expect((await second.socket.timeout(5000).emitWithAck('workspace:join', { workspaceId: ws })).ok).toBe(false);
    } finally {
      sockets.forEach((socket) => socket.disconnect());
    }
  });
});

describe('documents', () => {
  it('uploads, indexes, downloads, and frees storage on delete', async () => {
    const owner = await createUser('docs');
    const ws = await createWorkspace(owner);
    const file = Buffer.from('Quarterly revenue grew strongly. '.repeat(20));
    const doc = await upload(ws, owner.token, file, 'text/plain', '../../my report.txt');
    expect(doc.status).toBe(201);
    expect(doc.json).toMatchObject({ sizeBytes: String(file.length), canExtractText: true });

    const docUrl = `/workspaces/${ws}/documents/${doc.json.id}`;
    const indexed = await call('POST', `${docUrl}/index`, {}, owner.token);
    expect(indexed.json).toMatchObject({ status: 'READY', chunkCount: 1 });
    expect(indexed.json.keywords).toContain('revenue');

    const link = await call('GET', `${docUrl}/download`, undefined, owner.token);
    const downloaded = await fetch(`${base}${link.json.url}`);
    expect(downloaded.headers.get('content-disposition')).toContain('attachment');
    expect(Buffer.from(await downloaded.arrayBuffer()).equals(file)).toBe(true);

    const used = async () => (await call('GET', `/workspaces/${ws}/billing/usage`, undefined, owner.token)).json.storageUsedBytes;
    expect(await used()).toBe(String(file.length));
    expect((await call('DELETE', docUrl, undefined, owner.token)).status).toBe(200);
    expect(await used()).toBe('0');
    expect((await fetch(`${base}${link.json.url}`)).status).toBe(404);
  });

  it('reads PDF text, and marks unreadable files as failed', async () => {
    const owner = await createUser('pdf');
    const ws = await createWorkspace(owner);
    const pdf = await upload(ws, owner.token, tinyPdf('Hello from a PDF'), 'application/pdf', 'a.pdf');
    await call('POST', `/workspaces/${ws}/documents/${pdf.json.id}/index`, {}, owner.token);
    const got = await call('GET', `/workspaces/${ws}/documents/${pdf.json.id}`, undefined, owner.token);
    expect(got.json.searchText).toContain('Hello from a PDF');

    const bad = await upload(ws, owner.token, Buffer.from('not a pdf'), 'application/pdf', 'b.pdf');
    expect((await call('POST', `/workspaces/${ws}/documents/${bad.json.id}/index`, {}, owner.token)).status).toBe(400);
    const list = await call('GET', `/workspaces/${ws}/documents`, undefined, owner.token);
    expect(list.json.find((d: Json) => d.id === bad.json.id).status).toBe('FAILED');
  });

  it('answers from anywhere in a long document, in Bangla too', async () => {
    const owner = await createUser('long');
    const ws = await createWorkspace(owner);
    const text = `${'Unrelated filler about office plants. '.repeat(3000)}\nপ্রজেক্টের বাজেট ৫০ লাখ টাকা।\n${'More filler text. '.repeat(500)}`;
    const doc = await upload(ws, owner.token, Buffer.from(text), 'text/plain', 'plan.txt');
    const docUrl = `/workspaces/${ws}/documents/${doc.json.id}`;
    const indexed = await call('POST', `${docUrl}/index`, {}, owner.token);
    expect(indexed.json.chunkCount).toBeGreaterThan(100);

    const question = 'আমাদের বাজেটের পরিমাণ কত?';
    const answer = await call('POST', `${docUrl}/ask`, { question }, owner.token);
    expect(answer.status).toBe(201);
    expect(answer.json.citations[0].excerpt).toContain('৫০ লাখ');

    const asked = await call('POST', `/workspaces/${ws}/ai/ask`, { question }, owner.token);
    expect(asked.json.sources).toEqual([
      expect.objectContaining({ number: 1, type: 'document', id: doc.json.id, excerpt: expect.stringContaining('৫০ লাখ') }),
    ]);
  });

  it('gives the workspace assistant due dates and assignees, but nothing private or deleted', async () => {
    const [owner, member, outsider] = await Promise.all(['asker', 'mate', 'stranger'].map(createUser));
    const ws = await createWorkspace(owner!);
    await join(ws, owner!, member!);
    const add = async (user: User, workspaceId: string, name: string, title: string) => {
      const project = await call('POST', `/workspaces/${workspaceId}/projects`, { name }, user.token);
      const task = await call(
        'POST',
        `/workspaces/${workspaceId}/projects/${project.json.id}/tasks`,
        { title, dueAt: '2020-01-01', ...(user === owner ? { assigneeId: member!.id } : {}) },
        user.token,
      );
      expect(task.status).toBe(201);
      return project.json.id as string;
    };
    await add(owner!, ws, 'Launch', 'Book venue');
    const gone = await add(owner!, ws, 'Old', 'Forgotten thing');
    await call('DELETE', `/workspaces/${ws}/projects/${gone}`, undefined, owner!.token);
    await add(outsider!, await createWorkspace(outsider!), 'Other', 'Secret task');
    await call('POST', `/workspaces/${ws}/chats`, { title: 'Overdue salary talk' }, member!.token);

    const records = await app.get(WorkspaceContextService).gather(ws, owner!.id, 'What is overdue?');
    expect(records.map((r) => r.title)).toEqual(['Book venue', 'Launch']);
    expect(records[0]!.context).toContain('assigned to mate; due 2020-01-01 (OVERDUE)');
  });

  it('rejects bad uploads', async () => {
    const [owner, other] = await Promise.all(['owner', 'other'].map(createUser));
    const [ws, otherWs] = await Promise.all([createWorkspace(owner!), createWorkspace(other!)]);
    const presign = (body: object) =>
      call('POST', `/workspaces/${ws}/documents/presign`, body, owner!.token);

    expect((await presign({ fileName: 'x.html', mimeType: 'text/html', sizeBytes: 5 })).status).toBe(400);

    const target = await presign({ fileName: 'x.txt', mimeType: 'text/plain', sizeBytes: 5 });
    const put = (body: string) => fetch(`${base}${target.json.uploadUrl}`, { method: 'PUT', body });
    expect((await put('too large')).status).toBe(400);
    const confirm = (workspaceId: string, user: User, storageKey = target.json.storageKey) =>
      call(
        'POST',
        `/workspaces/${workspaceId}/documents/confirm`,
        { storageKey, title: 'x', fileName: 'x.txt', mimeType: 'text/plain' },
        user.token,
      );
    expect((await confirm(ws, owner!)).status).toBe(400); // nothing stored yet
    expect((await put('12345')).status).toBe(204);
    expect((await confirm(otherWs, other!)).status).toBe(400); // another tenant's file
    expect((await confirm(ws, owner!, `workspaces/${ws}/documents/../../../etc/passwd`)).status).toBe(400);
    expect((await confirm(ws, owner!)).status).toBe(201);
    expect((await confirm(ws, owner!)).status).toBe(409);

    // An upload token is not an access token.
    const uploadToken = new URL(target.json.uploadUrl, base).searchParams.get('token')!;
    expect((await call('GET', '/auth/me', undefined, uploadToken)).status).toBe(401);
  });

  it('enforces the storage limit', async () => {
    const owner = await createUser('storage');
    const ws = await createWorkspace(owner);
    await prisma.workspace.update({ where: { id: ws }, data: { storageUsedBytes: 500n * 1024n * 1024n } });
    const res = await call(
      'POST',
      `/workspaces/${ws}/documents/presign`,
      { fileName: 'x.txt', mimeType: 'text/plain', sizeBytes: 1 },
      owner.token,
    );
    expect(res.status).toBe(403);
  });
});

describe('chat streaming flag', () => {
  it('sends deltas only while ai.streaming is on', async () => {
    const owner = await createUser('chat');
    const ws = await createWorkspace(owner);
    const chat = await call('POST', `/workspaces/${ws}/chats`, {}, owner.token);
    const ask = async () =>
      (await call('POST', `/workspaces/${ws}/chats/${chat.json.id}/messages/stream`, { content: 'hi' }, owner.token)).text;
    const setFlag = (enabled: boolean) =>
      prisma.featureFlag.upsert({
        where: { key: 'ai.streaming' },
        update: { enabled },
        create: { key: 'ai.streaming', enabled },
      });

    await setFlag(false);
    const off = await ask();
    expect(off).not.toContain('"type":"delta"');
    expect(off).toContain('"type":"done"');
    await setFlag(true);
    expect(await ask()).toContain('"type":"delta"');
  });
});

describe('stripe webhooks', () => {
  const stripe = new Stripe('sk_test_unused');
  const send = (type: string, object: object) => {
    const payload = JSON.stringify({ id: `evt_${randomUUID()}`, object: 'event', type, data: { object } });
    return fetch(`${base}/webhooks/stripe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'stripe-signature': stripe.webhooks.generateTestHeaderString({ payload, secret: 'whsec_e2e' }),
      },
      body: payload,
    });
  };

  it('records the plan, invoices, and payments, in any order', async () => {
    const owner = await createUser('billing');
    const ws = await createWorkspace(owner);
    const customer = `cus_${randomUUID()}`;
    const subscription = `sub_${randomUUID()}`;
    await send('checkout.session.completed', { customer, subscription, metadata: { workspaceId: ws, plan: 'PRO' } });

    const invoice = (over: object) => ({
      id: `in_${customer}`,
      customer,
      number: 'A-1',
      amount_due: 2000,
      amount_paid: 0,
      currency: 'usd',
      status: 'open',
      status_transitions: { paid_at: null },
      period_start: 1,
      period_end: 2,
      due_date: null,
      ...over,
    });
    await send('invoice.payment_failed', invoice({}));
    const paid = await send('invoice.paid', invoice({ status: 'paid', amount_paid: 2000, status_transitions: { paid_at: 1700000000 } }));
    expect(paid.status).toBe(201);
    await send('invoice.finalized', invoice({})); // late, older event

    const get = async (path: string) => (await call('GET', `/workspaces/${ws}/billing/${path}`, undefined, owner.token)).json;
    expect(await get('invoices')).toMatchObject([{ status: 'PAID', amountPaidCents: 2000 }]);
    expect(await get('payments')).toMatchObject([{ status: 'SUCCEEDED', amountCents: 2000 }]);
    expect((await get('usage')).plan).toBe('PRO');

    const change = (type: string, price: string, status: string) =>
      send(type, {
        id: subscription,
        status,
        metadata: { workspaceId: ws },
        items: { data: [{ price: { id: price }, current_period_start: 1, current_period_end: 2 }] },
        cancel_at_period_end: false,
        canceled_at: null,
      });
    await change('customer.subscription.updated', 'price_ent', 'active');
    expect((await get('usage')).plan).toBe('ENTERPRISE');
    // A second checkout would bill twice.
    expect((await call('POST', `/workspaces/${ws}/billing/checkout`, { plan: 'PRO' }, owner.token)).status).toBe(400);
    await change('customer.subscription.deleted', 'price_ent', 'canceled');
    expect((await get('usage')).plan).toBe('FREE');
    expect((await notificationsFor(owner)).filter((n) => n.type === 'BILLING')).toHaveLength(3);
  });

  it('rejects a bad signature', async () => {
    const res = await fetch(`${base}/webhooks/stripe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'stripe-signature': 't=1,v1=bad' },
      body: '{}',
    });
    expect(res.status).toBe(400);
  });
});

function tinyPdf(text: string): Buffer {
  const stream = `BT /F1 24 Tf 72 700 Td (${text}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}

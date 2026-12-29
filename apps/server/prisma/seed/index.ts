import { PrismaClient, PlanTier, PlatformRole, WorkspaceRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

/** The local password is in the README, so production has to bring its own. */
function seedPassword(): string {
  const password = process.env.SEED_PASSWORD;
  if (password && password.length >= 12) return password;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Set SEED_PASSWORD (at least 12 characters) to seed in production');
  }
  return password || 'Password123!';
}

async function main() {
  const passwordHash = await bcrypt.hash(seedPassword(), 12);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@aiworkspace.pro' },
    update: {},
    create: {
      email: 'admin@aiworkspace.pro',
      name: 'Platform Admin',
      passwordHash,
      emailVerifiedAt: new Date(),
      platformRole: PlatformRole.SUPER_ADMIN,
    },
  });

  const demo = await prisma.user.upsert({
    where: { email: 'demo@aiworkspace.pro' },
    update: {},
    create: {
      email: 'demo@aiworkspace.pro',
      name: 'Demo Owner',
      passwordHash,
      emailVerifiedAt: new Date(),
      platformRole: PlatformRole.USER,
    },
  });

  const workspace = await prisma.workspace.upsert({
    where: { slug: 'demo' },
    update: {},
    create: {
      name: 'Demo Workspace',
      slug: 'demo',
      ownerId: demo.id,
      description: 'Seeded workspace for local development',
      members: {
        create: [
          { userId: demo.id, role: WorkspaceRole.OWNER },
          { userId: admin.id, role: WorkspaceRole.MANAGER },
        ],
      },
      subscription: {
        create: {
          plan: PlanTier.PRO,
          status: 'ACTIVE',
          seats: 10,
        },
      },
    },
  });

  const project = await prisma.project.upsert({
    where: { id: '00000000-0000-4000-8000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-4000-8000-000000000001',
      workspaceId: workspace.id,
      name: 'Launch AI Workspace Pro',
      description: 'Initial product milestones',
      color: '#0f172a',
    },
  });

  await prisma.task.createMany({
    data: [
      {
        workspaceId: workspace.id,
        projectId: project.id,
        creatorId: demo.id,
        assigneeId: demo.id,
        title: 'Finish database schema',
        status: 'DONE',
        priority: 'HIGH',
        position: 1,
      },
      {
        workspaceId: workspace.id,
        projectId: project.id,
        creatorId: demo.id,
        assigneeId: admin.id,
        title: 'Build authentication APIs',
        status: 'IN_PROGRESS',
        priority: 'URGENT',
        position: 2,
      },
      {
        workspaceId: workspace.id,
        projectId: project.id,
        creatorId: demo.id,
        title: 'Design dashboard widgets',
        status: 'TODO',
        priority: 'MEDIUM',
        position: 3,
      },
    ],
    skipDuplicates: true,
  });

  await prisma.featureFlag.upsert({
    where: { key: 'ai.streaming' },
    update: { enabled: true },
    create: {
      key: 'ai.streaming',
      description: 'Enable SSE streaming for AI chat',
      enabled: true,
    },
  });

  await prisma.promptTemplate.upsert({
    where: { id: '00000000-0000-4000-8000-000000000010' },
    update: {},
    create: {
      id: '00000000-0000-4000-8000-000000000010',
      workspaceId: workspace.id,
      ownerId: demo.id,
      name: 'Executive summary',
      category: 'documents',
      content: 'Summarize the following document for an executive audience in 5 bullets.',
      isPublic: true,
    },
  });

  await prisma.notificationPreference.upsert({
    where: { userId: demo.id },
    update: {},
    create: { userId: demo.id },
  });

  const team = await prisma.team.upsert({
    where: { workspaceId_name: { workspaceId: workspace.id, name: 'Core Product' } },
    update: {},
    create: {
      workspaceId: workspace.id,
      name: 'Core Product',
      description: 'Primary product engineering team',
      members: {
        create: [
          { userId: demo.id, role: 'LEAD' },
          { userId: admin.id, role: 'MEMBER' },
        ],
      },
    },
  });

  await prisma.project.update({
    where: { id: project.id },
    data: { teamId: team.id },
  });

  const channel = await prisma.channel.upsert({
    where: { workspaceId_name: { workspaceId: workspace.id, name: 'general' } },
    update: {},
    create: {
      workspaceId: workspace.id,
      name: 'general',
      description: 'Workspace-wide announcements and chat',
      createdById: demo.id,
      members: {
        create: [{ userId: demo.id }, { userId: admin.id }],
      },
    },
  });

  const existingMsg = await prisma.message.findFirst({
    where: { channelId: channel.id, authorId: demo.id },
  });
  if (!existingMsg) {
    await prisma.message.create({
      data: {
        workspaceId: workspace.id,
        channelId: channel.id,
        authorId: demo.id,
        body: 'Welcome to Demo Workspace messaging — distinct from AI chats.',
      },
    });
  }

  await prisma.activityLog.create({
    data: {
      workspaceId: workspace.id,
      actorId: demo.id,
      projectId: project.id,
      verb: 'workspace.seeded',
      summary: 'Seeded demo workspace with teams, channels, and projects',
    },
  });

  // eslint-disable-next-line no-console
  console.log('Seed complete:', {
    admin: admin.email,
    demo: demo.email,
    workspace: workspace.slug,
    team: team.name,
    channel: channel.name,
    password: process.env.SEED_PASSWORD ? 'SEED_PASSWORD' : 'Password123!',
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

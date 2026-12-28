-- Complete DB requirements: TeamMember.user FK, TeamMember.role, Channels + Messages

-- Team members: add role + user FK (was missing relation)
ALTER TABLE "team_members" ADD COLUMN IF NOT EXISTS "role" TEXT NOT NULL DEFAULT 'MEMBER';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'team_members_userId_fkey'
  ) THEN
    ALTER TABLE "team_members"
      ADD CONSTRAINT "team_members_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Workspace collaboration channels
CREATE TABLE IF NOT EXISTS "channels" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isPrivate" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "channels_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "channels_workspaceId_name_key" ON "channels"("workspaceId", "name");
CREATE INDEX IF NOT EXISTS "channels_workspaceId_idx" ON "channels"("workspaceId");
CREATE INDEX IF NOT EXISTS "channels_createdById_idx" ON "channels"("createdById");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'channels_workspaceId_fkey') THEN
    ALTER TABLE "channels" ADD CONSTRAINT "channels_workspaceId_fkey"
      FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'channels_createdById_fkey') THEN
    ALTER TABLE "channels" ADD CONSTRAINT "channels_createdById_fkey"
      FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "channel_members" (
    "id" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "channel_members_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "channel_members_channelId_userId_key" ON "channel_members"("channelId", "userId");
CREATE INDEX IF NOT EXISTS "channel_members_userId_idx" ON "channel_members"("userId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'channel_members_channelId_fkey') THEN
    ALTER TABLE "channel_members" ADD CONSTRAINT "channel_members_channelId_fkey"
      FOREIGN KEY ("channelId") REFERENCES "channels"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'channel_members_userId_fkey') THEN
    ALTER TABLE "channel_members" ADD CONSTRAINT "channel_members_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Messages (collab) — distinct from chat_messages (AI)
CREATE TABLE IF NOT EXISTS "messages" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "parentId" TEXT,
    "body" TEXT NOT NULL,
    "editedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "messages_channelId_createdAt_idx" ON "messages"("channelId", "createdAt");
CREATE INDEX IF NOT EXISTS "messages_workspaceId_createdAt_idx" ON "messages"("workspaceId", "createdAt");
CREATE INDEX IF NOT EXISTS "messages_authorId_idx" ON "messages"("authorId");
CREATE INDEX IF NOT EXISTS "messages_parentId_idx" ON "messages"("parentId");
CREATE INDEX IF NOT EXISTS "messages_deletedAt_idx" ON "messages"("deletedAt");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_workspaceId_fkey') THEN
    ALTER TABLE "messages" ADD CONSTRAINT "messages_workspaceId_fkey"
      FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_channelId_fkey') THEN
    ALTER TABLE "messages" ADD CONSTRAINT "messages_channelId_fkey"
      FOREIGN KEY ("channelId") REFERENCES "channels"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_authorId_fkey') THEN
    ALTER TABLE "messages" ADD CONSTRAINT "messages_authorId_fkey"
      FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_parentId_fkey') THEN
    ALTER TABLE "messages" ADD CONSTRAINT "messages_parentId_fkey"
      FOREIGN KEY ("parentId") REFERENCES "messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

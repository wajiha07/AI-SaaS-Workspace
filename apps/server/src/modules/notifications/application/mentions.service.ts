import { Injectable } from '@nestjs/common';
import { mentionedNames } from '@ai-workspace/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

@Injectable()
export class MentionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Members a text mentions with `@Name`. With `channelId`, only those in that channel. */
  async find(workspaceId: string, text: string, authorId: string, channelId?: string): Promise<string[]> {
    if (!text.includes('@')) return [];
    const members = await this.prisma.workspaceMember.findMany({
      where: {
        workspaceId,
        userId: { not: authorId },
        user: {
          deletedAt: null,
          ...(channelId ? { channelMemberships: { some: { channelId } } } : {}),
        },
      },
      select: { userId: true, user: { select: { name: true } } },
    });
    const names = mentionedNames(text, members.map((m) => m.user.name));
    return members.filter((m) => names.has(m.user.name.toLowerCase())).map((m) => m.userId);
  }

  async notify(
    workspaceId: string,
    userIds: string[],
    input: { title: string; body: string; href: string },
  ): Promise<void> {
    for (const userId of userIds) {
      await this.notifications.notify({
        ...input,
        userId,
        workspaceId,
        type: 'MENTION',
        body: input.body.slice(0, 200),
        email: true,
      });
    }
  }
}

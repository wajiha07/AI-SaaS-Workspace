import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { MentionsService } from '../../notifications/application/mentions.service';
import { ActivityLogService } from '../../audit/application/activity-log.service';
import { RealtimeGateway } from '../../../gateway/realtime.gateway';

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogService,
    private readonly mentions: MentionsService,
    @Optional() private readonly realtime?: RealtimeGateway,
  ) {}

  listChannels(workspaceId: string, userId: string) {
    return this.prisma.channel.findMany({
      where: {
        workspaceId,
        archivedAt: null,
        OR: [{ isPrivate: false }, { members: { some: { userId } } }],
      },
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { messages: true, members: true } },
      },
    });
  }

  async createChannel(
    workspaceId: string,
    userId: string,
    dto: { name: string; description?: string; isPrivate?: boolean },
  ) {
    const channel = await this.prisma.channel.create({
      data: {
        workspaceId,
        name: dto.name.trim().replace(/\s+/g, '-').toLowerCase(),
        description: dto.description,
        isPrivate: dto.isPrivate ?? false,
        createdById: userId,
        members: { create: { userId } },
      },
    });
    await this.activity.record({
      workspaceId,
      actorId: userId,
      verb: 'channel.created',
      summary: `Created channel #${channel.name}`,
    });
    return channel;
  }

  async listMessages(
    workspaceId: string,
    channelId: string,
    userId: string,
    opts: { cursor?: string; take?: number },
  ) {
    await this.ensureChannel(workspaceId, channelId, userId);
    const take = Math.min(Math.max(opts.take ?? 50, 1), 100);
    const items = await this.prisma.message.findMany({
      where: {
        workspaceId,
        channelId,
        deletedAt: null,
        parentId: null,
        ...(opts.cursor ? { createdAt: { lt: new Date(opts.cursor) } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
      include: {
        author: { select: { id: true, name: true, avatarUrl: true } },
        _count: { select: { replies: true } },
      },
    });
    return { items: items.reverse(), nextCursor: items[0]?.createdAt?.toISOString() ?? null };
  }

  async postMessage(
    workspaceId: string,
    channelId: string,
    authorId: string,
    dto: { body: string; parentId?: string },
  ) {
    const channel = await this.ensureChannel(workspaceId, channelId, authorId);
    const message = await this.prisma.message.create({
      data: {
        workspaceId,
        channelId,
        authorId,
        body: dto.body,
        parentId: dto.parentId ?? null,
      },
      include: {
        author: { select: { id: true, name: true, avatarUrl: true } },
      },
    });

    if (channel.isPrivate) {
      const members = await this.prisma.channelMember.findMany({
        where: { channelId, user: { memberships: { some: { workspaceId } } } },
        select: { userId: true },
      });
      this.realtime?.emitToUsers(
        members.map((m) => m.userId),
        'message:created',
        { channelId, message },
      );
    } else {
      this.realtime?.emitToWorkspace(workspaceId, 'message:created', { channelId, message });
    }

    const mentioned = await this.mentions.find(
      workspaceId,
      dto.body,
      authorId,
      channel.isPrivate ? channelId : undefined,
    );
    void this.mentions.notify(workspaceId, mentioned, {
      title: `${message.author.name} mentioned you in #${channel.name}`,
      body: message.body,
      href: `/messages?channel=${channelId}`,
    });

    await this.activity.record({
      workspaceId,
      actorId: authorId,
      verb: 'message.created',
      summary: `Posted in #${channel.name}`,
      metadata: { channelId, messageId: message.id } as Record<string, string>,
    });

    return message;
  }

  async editMessage(workspaceId: string, messageId: string, userId: string, body: string) {
    const message = await this.prisma.message.findFirst({
      where: { id: messageId, workspaceId, deletedAt: null },
    });
    if (!message) throw new NotFoundException('Message not found');
    if (message.authorId !== userId) throw new ForbiddenException('Not your message');

    return this.prisma.message.update({
      where: { id: messageId },
      data: { body, editedAt: new Date() },
      include: { author: { select: { id: true, name: true, avatarUrl: true } } },
    });
  }

  async deleteMessage(workspaceId: string, messageId: string, userId: string) {
    const message = await this.prisma.message.findFirst({
      where: { id: messageId, workspaceId, deletedAt: null },
    });
    if (!message) throw new NotFoundException('Message not found');
    if (message.authorId !== userId) throw new ForbiddenException('Not your message');

    await this.prisma.message.update({
      where: { id: messageId },
      data: { deletedAt: new Date() },
    });
    return { success: true };
  }

  private async ensureChannel(workspaceId: string, channelId: string, userId: string) {
    const channel = await this.prisma.channel.findFirst({
      where: {
        id: channelId,
        workspaceId,
        archivedAt: null,
        OR: [{ isPrivate: false }, { members: { some: { userId } } }],
      },
    });
    if (!channel) throw new NotFoundException('Channel not found');
    return channel;
  }
}

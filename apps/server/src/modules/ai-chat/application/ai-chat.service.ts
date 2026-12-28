import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import type { CreateChatDto } from '../presentation/dto/chat.dto';

@Injectable()
export class AiChatService {
  constructor(private readonly prisma: PrismaService) {}

  list(workspaceId: string, ownerId: string) {
    return this.prisma.chat.findMany({
      where: { workspaceId, ownerId, deletedAt: null },
      orderBy: [{ isPinned: 'desc' }, { lastMessageAt: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        title: true,
        isPinned: true,
        folderId: true,
        lastMessageAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async get(workspaceId: string, chatId: string, ownerId: string) {
    const chat = await this.prisma.chat.findFirst({
      where: { id: chatId, workspaceId, ownerId, deletedAt: null },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!chat) throw new NotFoundException('Chat not found');
    return chat;
  }

  create(workspaceId: string, ownerId: string, dto: CreateChatDto) {
    return this.prisma.chat.create({
      data: {
        workspaceId,
        ownerId,
        title: dto.title ?? 'New chat',
        folderId: dto.folderId ?? null,
        systemPrompt: dto.systemPrompt,
        model: dto.model,
      },
    });
  }

  async rename(workspaceId: string, chatId: string, ownerId: string, dto: { title: string }) {
    await this.ensureChat(workspaceId, chatId, ownerId);
    return this.prisma.chat.update({
      where: { id: chatId },
      data: { title: dto.title },
    });
  }

  async pin(workspaceId: string, chatId: string, ownerId: string, isPinned: boolean) {
    await this.ensureChat(workspaceId, chatId, ownerId);
    return this.prisma.chat.update({
      where: { id: chatId },
      data: { isPinned },
    });
  }

  async moveToFolder(
    workspaceId: string,
    chatId: string,
    ownerId: string,
    folderId: string | null,
  ) {
    await this.ensureChat(workspaceId, chatId, ownerId);
    if (folderId) {
      const folder = await this.prisma.chatFolder.findFirst({
        where: { id: folderId, workspaceId },
      });
      if (!folder) throw new NotFoundException('Folder not found');
    }
    return this.prisma.chat.update({
      where: { id: chatId },
      data: { folderId },
    });
  }

  async updateSettings(
    workspaceId: string,
    chatId: string,
    ownerId: string,
    data: { title?: string; systemPrompt?: string | null; model?: string | null; folderId?: string | null },
  ) {
    await this.ensureChat(workspaceId, chatId, ownerId);
    return this.prisma.chat.update({
      where: { id: chatId },
      data: {
        title: data.title,
        systemPrompt: data.systemPrompt === undefined ? undefined : data.systemPrompt,
        model: data.model === undefined ? undefined : data.model,
        folderId: data.folderId === undefined ? undefined : data.folderId,
      },
    });
  }

  async exportMarkdown(workspaceId: string, chatId: string, ownerId: string) {
    const chat = await this.get(workspaceId, chatId, ownerId);
    const lines = [
      `# ${chat.title}`,
      '',
      chat.systemPrompt ? `> System: ${chat.systemPrompt}\n` : '',
      ...chat.messages.map((m) => {
        const role = m.role === 'USER' ? 'You' : m.role === 'ASSISTANT' ? 'Assistant' : m.role;
        return `## ${role}\n\n${m.content}\n`;
      }),
    ];
    return {
      title: chat.title,
      filename: `${chat.title.replace(/[^\w\-]+/g, '-').slice(0, 60) || 'chat'}.md`,
      markdown: lines.filter(Boolean).join('\n'),
      exportedAt: new Date().toISOString(),
    };
  }

  async remove(workspaceId: string, chatId: string, ownerId: string) {
    await this.ensureChat(workspaceId, chatId, ownerId);
    await this.prisma.chat.update({
      where: { id: chatId },
      data: { deletedAt: new Date() },
    });
    return { success: true };
  }

  private async ensureChat(workspaceId: string, chatId: string, ownerId: string) {
    const chat = await this.prisma.chat.findFirst({
      where: { id: chatId, workspaceId, ownerId, deletedAt: null },
    });
    if (!chat) throw new NotFoundException('Chat not found');
    return chat;
  }
}

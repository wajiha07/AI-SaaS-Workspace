import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class ChatFoldersService {
  constructor(private readonly prisma: PrismaService) {}

  list(workspaceId: string) {
    return this.prisma.chatFolder.findMany({
      where: { workspaceId },
      orderBy: { name: 'asc' },
      include: { _count: { select: { chats: true } } },
    });
  }

  async create(workspaceId: string, name: string) {
    try {
      return await this.prisma.chatFolder.create({
        data: { workspaceId, name: name.trim() },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Folder name already exists');
      }
      throw err;
    }
  }

  async rename(workspaceId: string, folderId: string, name: string) {
    await this.ensure(workspaceId, folderId);
    return this.prisma.chatFolder.update({
      where: { id: folderId },
      data: { name: name.trim() },
    });
  }

  async remove(workspaceId: string, folderId: string) {
    await this.ensure(workspaceId, folderId);
    await this.prisma.$transaction([
      this.prisma.chat.updateMany({
        where: { workspaceId, folderId },
        data: { folderId: null },
      }),
      this.prisma.chatFolder.delete({ where: { id: folderId } }),
    ]);
    return { success: true };
  }

  private async ensure(workspaceId: string, folderId: string) {
    const folder = await this.prisma.chatFolder.findFirst({
      where: { id: folderId, workspaceId },
    });
    if (!folder) throw new NotFoundException('Folder not found');
    return folder;
  }
}

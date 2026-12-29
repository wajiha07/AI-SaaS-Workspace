import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(workspaceId: string, userId: string, q: string, limit = 10) {
    const query = q.trim();
    if (!query) {
      return { projects: [], tasks: [], documents: [], chats: [], members: [] };
    }

    const [projects, tasks, documents, chats, members] = await Promise.all([
      this.prisma.project.findMany({
        where: {
          workspaceId,
          deletedAt: null,
          OR: [
            { name: { contains: query, mode: 'insensitive' } },
            { description: { contains: query, mode: 'insensitive' } },
          ],
        },
        take: limit,
        select: { id: true, name: true, description: true },
      }),
      this.prisma.task.findMany({
        where: {
          workspaceId,
          deletedAt: null,
          project: { deletedAt: null },
          OR: [
            { title: { contains: query, mode: 'insensitive' } },
            { description: { contains: query, mode: 'insensitive' } },
          ],
        },
        take: limit,
        select: { id: true, title: true, status: true, projectId: true },
      }),
      this.prisma.document.findMany({
        where: {
          workspaceId,
          deletedAt: null,
          OR: [
            { title: { contains: query, mode: 'insensitive' } },
            { fileName: { contains: query, mode: 'insensitive' } },
            { searchText: { contains: query, mode: 'insensitive' } },
          ],
        },
        take: limit,
        select: { id: true, title: true, fileName: true, status: true },
      }),
      this.prisma.chat.findMany({
        where: {
          workspaceId,
          ownerId: userId, // chats are private to their owner
          deletedAt: null,
          title: { contains: query, mode: 'insensitive' },
        },
        take: limit,
        select: { id: true, title: true, lastMessageAt: true },
      }),
      this.prisma.workspaceMember.findMany({
        where: {
          workspaceId,
          OR: [
            { user: { name: { contains: query, mode: 'insensitive' } } },
            { user: { email: { contains: query, mode: 'insensitive' } } },
          ],
        },
        take: limit,
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true } },
        },
      }),
    ]);

    return {
      projects,
      tasks,
      documents,
      chats,
      members: members.map((m) => ({ ...m.user, role: m.role })),
    };
  }
}

import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class PromptTemplatesService {
  constructor(private readonly prisma: PrismaService) {}

  list(workspaceId: string, ownerId: string) {
    return this.prisma.promptTemplate.findMany({
      where: {
        OR: [
          { workspaceId },
          { ownerId, workspaceId: null },
          { isPublic: true },
        ],
      },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  }

  create(
    workspaceId: string,
    ownerId: string,
    data: {
      name: string;
      content: string;
      description?: string;
      category?: string;
      isPublic?: boolean;
    },
  ) {
    return this.prisma.promptTemplate.create({
      data: {
        workspaceId,
        ownerId,
        name: data.name.trim(),
        content: data.content,
        description: data.description,
        category: data.category ?? 'general',
        isPublic: data.isPublic ?? false,
      },
    });
  }

  async update(
    workspaceId: string,
    templateId: string,
    ownerId: string,
    data: {
      name?: string;
      content?: string;
      description?: string;
      category?: string;
      isPublic?: boolean;
    },
  ) {
    await this.ensureOwned(workspaceId, templateId, ownerId);
    return this.prisma.promptTemplate.update({
      where: { id: templateId },
      data: {
        name: data.name?.trim(),
        content: data.content,
        description: data.description,
        category: data.category,
        isPublic: data.isPublic,
      },
    });
  }

  async remove(workspaceId: string, templateId: string, ownerId: string) {
    await this.ensureOwned(workspaceId, templateId, ownerId);
    await this.prisma.promptTemplate.delete({ where: { id: templateId } });
    return { success: true };
  }

  private async ensureOwned(workspaceId: string, templateId: string, ownerId: string) {
    const tpl = await this.prisma.promptTemplate.findFirst({
      where: { id: templateId, workspaceId, ownerId },
    });
    if (!tpl) throw new NotFoundException('Template not found');
    return tpl;
  }
}

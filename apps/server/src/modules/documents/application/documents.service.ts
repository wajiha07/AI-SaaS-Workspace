import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ALLOWED_UPLOAD_MIME, MAX_UPLOAD_BYTES } from '@ai-workspace/shared';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../../prisma/prisma.service';
import { QueueService } from '../../../common/queue/queue.service';
import { OpenAiAdapter } from '../../ai-chat/infrastructure/openai.adapter';
import { MockAiAdapter } from '../../ai-chat/infrastructure/mock-ai.adapter';
import { AiUsageService } from '../../ai-chat/application/ai-usage.service';
import type { ConfirmDocumentDto, PresignDocumentDto } from '../presentation/dto/document.dto';

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: QueueService,
    private readonly openai: OpenAiAdapter,
    private readonly mock: MockAiAdapter,
    private readonly usage: AiUsageService,
  ) {}

  private provider() {
    return this.openai.configured ? this.openai : this.mock;
  }

  list(workspaceId: string) {
    return this.prisma.document.findMany({
      where: { workspaceId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        fileName: true,
        mimeType: true,
        sizeBytes: true,
        status: true,
        summary: true,
        folderId: true,
        createdAt: true,
        uploader: { select: { id: true, name: true } },
      },
    });
  }

  async get(workspaceId: string, documentId: string) {
    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, workspaceId, deletedAt: null },
      include: {
        versions: { orderBy: { version: 'desc' }, take: 10 },
        chunks: { orderBy: { chunkIndex: 'asc' }, take: 20 },
        uploader: { select: { id: true, name: true, email: true } },
      },
    });
    if (!doc) throw new NotFoundException('Document not found');
    return {
      ...doc,
      sizeBytes: doc.sizeBytes.toString(),
      versions: doc.versions.map((v) => ({ ...v, sizeBytes: v.sizeBytes.toString() })),
    };
  }

  async presign(workspaceId: string, dto: PresignDocumentDto) {
    if (!ALLOWED_UPLOAD_MIME.includes(dto.mimeType as (typeof ALLOWED_UPLOAD_MIME)[number])) {
      throw new BadRequestException('MIME type not allowed');
    }
    if (dto.sizeBytes > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('File too large');
    }

    const key = `workspaces/${workspaceId}/documents/${randomUUID()}/${dto.fileName}`;
    return {
      uploadUrl: `http://localhost:4000/api/v1/workspaces/${workspaceId}/documents/dev-upload?key=${encodeURIComponent(key)}`,
      storageKey: key,
      headers: { 'Content-Type': dto.mimeType },
      expiresIn: 900,
    };
  }

  async confirm(workspaceId: string, uploaderId: string, dto: ConfirmDocumentDto) {
    if (!dto.storageKey.startsWith(`workspaces/${workspaceId}/`)) {
      throw new BadRequestException('Invalid storage key');
    }

    const doc = await this.prisma.document.create({
      data: {
        workspaceId,
        uploaderId,
        folderId: dto.folderId,
        title: dto.title,
        fileName: dto.fileName,
        mimeType: dto.mimeType,
        sizeBytes: BigInt(dto.sizeBytes),
        storageKey: dto.storageKey,
        status: 'PENDING',
        versions: {
          create: {
            version: 1,
            storageKey: dto.storageKey,
            sizeBytes: BigInt(dto.sizeBytes),
            createdById: uploaderId,
          },
        },
      },
    });

    await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: { storageUsedBytes: { increment: BigInt(dto.sizeBytes) } },
    });

    return {
      ...doc,
      sizeBytes: doc.sizeBytes.toString(),
    };
  }

  /**
   * Queue (or synchronously process) document text for chunking + AI summary.
   */
  async indexDocument(
    workspaceId: string,
    documentId: string,
    text: string,
    opts: { sync?: boolean } = {},
  ) {
    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, workspaceId, deletedAt: null },
    });
    if (!doc) throw new NotFoundException('Document not found');
    if (!text?.trim()) throw new BadRequestException('text is required for indexing');

    await this.prisma.document.update({
      where: { id: documentId },
      data: { status: 'PROCESSING', searchText: text.slice(0, 50_000) },
    });

    if (opts.sync) {
      return this.processIndex(workspaceId, documentId, text);
    }

    await this.queues.enqueueDocumentIndex({ workspaceId, documentId, text });
    return { queued: true, documentId, status: 'PROCESSING' };
  }

  async processIndex(workspaceId: string, documentId: string, text: string) {
    await this.usage.assertWithinQuota(workspaceId);

    const chunks = chunkText(text, 1200);
    await this.prisma.documentChunk.deleteMany({ where: { documentId } });
    await this.prisma.documentChunk.createMany({
      data: chunks.map((content, chunkIndex) => ({
        documentId,
        chunkIndex,
        content,
        tokenCount: Math.ceil(content.length / 4),
      })),
    });

    const provider = this.provider();
    const summaryResult = await provider.completeChat({
      messages: [
        {
          role: 'system',
          content: 'Summarize the document for a busy professional. Use short bullets for key points.',
        },
        { role: 'user', content: text.slice(0, 12_000) },
      ],
      maxTokens: 600,
    });

    const keywords = extractKeywords(text);

    const updated = await this.prisma.document.update({
      where: { id: documentId },
      data: {
        status: 'READY',
        summary: summaryResult.content,
        keywords,
        searchText: text.slice(0, 50_000),
        errorMessage: null,
      },
    });

    await this.usage.recordTokens(workspaceId, summaryResult.usage.totalTokens, {
      documentId,
      action: 'index_summary',
      provider: provider.name,
    });

    return {
      id: updated.id,
      status: updated.status,
      summary: updated.summary,
      keywords: updated.keywords,
      chunkCount: chunks.length,
    };
  }

  async ask(workspaceId: string, documentId: string, question: string) {
    await this.usage.assertWithinQuota(workspaceId);

    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, workspaceId, deletedAt: null },
      include: { chunks: { orderBy: { chunkIndex: 'asc' }, take: 8 } },
    });
    if (!doc) throw new NotFoundException('Document not found');

    const context =
      doc.chunks.length > 0
        ? doc.chunks.map((c) => c.content).join('\n\n')
        : doc.searchText || doc.summary || `${doc.title}\n${doc.fileName}`;

    const provider = this.provider();
    const result = await provider.completeChat({
      messages: [
        {
          role: 'system',
          content:
            'Answer using only the provided document context. If the answer is not in the context, say you do not know.',
        },
        {
          role: 'user',
          content: `Document: ${doc.title}\n\nContext:\n${context.slice(0, 14000)}\n\nQuestion: ${question}`,
        },
      ],
      maxTokens: 800,
    });

    await this.usage.recordTokens(workspaceId, result.usage.totalTokens, {
      documentId,
      action: 'ask',
      provider: provider.name,
    });

    return {
      answer: result.content,
      model: result.model,
      provider: provider.name,
      usage: result.usage,
      citations: doc.chunks.slice(0, 3).map((c) => ({
        chunkIndex: c.chunkIndex,
        excerpt: c.content.slice(0, 180),
      })),
    };
  }

  async remove(workspaceId: string, documentId: string) {
    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, workspaceId, deletedAt: null },
    });
    if (!doc) throw new NotFoundException('Document not found');
    await this.prisma.document.update({
      where: { id: documentId },
      data: { deletedAt: new Date() },
    });
    return { success: true };
  }
}

function chunkText(text: string, size: number): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];
  const parts: string[] = [];
  for (let i = 0; i < cleaned.length; i += size) {
    parts.push(cleaned.slice(i, i + size));
  }
  return parts.slice(0, 40);
}

function extractKeywords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 4);
  const freq = new Map<string, number>();
  for (const w of words) freq.set(w, (freq.get(w) ?? 0) + 1);
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([w]) => w);
}

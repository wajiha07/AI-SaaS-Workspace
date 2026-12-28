import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ALLOWED_UPLOAD_MIME, MAX_UPLOAD_BYTES } from '@ai-workspace/shared';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../../prisma/prisma.service';
import { PlanLimitsService } from '../../../common/plan/plan-limits.service';
import { STORAGE } from '../../../common/storage/storage.token';
import type { StorageDriver } from '../../../common/storage/storage.types';
import { canExtractText, extractText } from '../infrastructure/text-extractor';
import { QueueService } from '../../../common/queue/queue.service';
import { ChatStreamingService } from '../../ai-chat/application/chat-streaming.service';
import type { AiChatMessage } from '../../ai-chat/domain/ai-provider.port';
import { AiUsageService } from '../../ai-chat/application/ai-usage.service';
import type { ConfirmDocumentDto, PresignDocumentDto } from '../presentation/dto/document.dto';

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: QueueService,
    private readonly config: ConfigService,
    private readonly ai: ChatStreamingService,
    private readonly usage: AiUsageService,
    private readonly limits: PlanLimitsService,
    @Inject(STORAGE) private readonly storage: StorageDriver,
  ) {}

  private async complete(messages: AiChatMessage[], maxTokens: number) {
    const model = this.config.get<string>('openai.model', 'gpt-4o');
    try {
      return await this.ai.completeWithFallback(messages, model, maxTokens);
    } catch (err) {
      throw new ServiceUnavailableException(err instanceof Error ? err.message : 'AI request failed');
    }
  }

  async list(workspaceId: string) {
    const docs = await this.prisma.document.findMany({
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
    return docs.map((doc) => ({ ...doc, sizeBytes: doc.sizeBytes.toString() }));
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
    if (!isAllowedMime(dto.mimeType)) {
      throw new BadRequestException('MIME type not allowed');
    }
    if (dto.sizeBytes > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('File too large');
    }

    await this.limits.assertCanStore(workspaceId, dto.sizeBytes);

    const safeName = dto.fileName.replace(/[^\w.-]+/g, '_').replace(/^\.+/, '').slice(-120) || 'file';
    const storageKey = `workspaces/${workspaceId}/documents/${randomUUID()}/${safeName}`;
    const upload = await this.storage.createUpload(storageKey, dto.mimeType, dto.sizeBytes);
    return { ...upload, storageKey };
  }

  /** Turns a finished upload into a document. */
  async confirm(workspaceId: string, uploaderId: string, dto: ConfirmDocumentDto) {
    const keyPattern = new RegExp(`^workspaces/${workspaceId}/documents/[0-9a-f-]{36}/[\\w.-]+$`);
    if (!keyPattern.test(dto.storageKey)) {
      throw new BadRequestException('Invalid storage key');
    }
    if (!isAllowedMime(dto.mimeType)) throw new BadRequestException('MIME type not allowed');
    if (dto.folderId) {
      const folder = await this.prisma.documentFolder.findFirst({
        where: { id: dto.folderId, workspaceId },
      });
      if (!folder) throw new NotFoundException('Folder not found');
    }
    const used = await this.prisma.document.findFirst({ where: { storageKey: dto.storageKey } });
    if (used) throw new ConflictException('Upload already confirmed');

    // Trust the stored object, not the size the client claims.
    const sizeBytes = await this.storage.size(dto.storageKey);
    if (sizeBytes === null) throw new BadRequestException('File has not been uploaded');
    try {
      if (sizeBytes > MAX_UPLOAD_BYTES) throw new BadRequestException('File too large');
      await this.limits.assertCanStore(workspaceId, sizeBytes);
    } catch (err) {
      await this.storage.remove(dto.storageKey);
      throw err;
    }

    const [doc] = await this.prisma.$transaction([
      this.prisma.document.create({
        data: {
          workspaceId,
          uploaderId,
          folderId: dto.folderId,
          title: dto.title,
          fileName: dto.fileName,
          mimeType: dto.mimeType,
          sizeBytes: BigInt(sizeBytes),
          storageKey: dto.storageKey,
          status: 'PENDING',
          versions: {
            create: {
              version: 1,
              storageKey: dto.storageKey,
              sizeBytes: BigInt(sizeBytes),
              createdById: uploaderId,
            },
          },
        },
      }),
      this.prisma.workspace.update({
        where: { id: workspaceId },
        data: { storageUsedBytes: { increment: BigInt(sizeBytes) } },
      }),
    ]);

    return {
      ...doc,
      sizeBytes: doc.sizeBytes.toString(),
      canExtractText: canExtractText(doc.mimeType),
    };
  }

  async download(workspaceId: string, documentId: string) {
    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, workspaceId, deletedAt: null },
    });
    if (!doc) throw new NotFoundException('Document not found');
    if ((await this.storage.size(doc.storageKey)) === null) {
      throw new NotFoundException('The original file is not available');
    }
    return this.storage.createDownload(doc.storageKey, doc.fileName);
  }

  /**
   * Queue (or synchronously process) document text for chunking + AI summary.
   */
  async indexDocument(
    workspaceId: string,
    documentId: string,
    pastedText: string | undefined,
    opts: { sync?: boolean } = {},
  ) {
    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, workspaceId, deletedAt: null },
    });
    if (!doc) throw new NotFoundException('Document not found');
    const text = pastedText?.trim() ? pastedText : await this.textFromFile(doc);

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

  /** Reads the uploaded file. A file we cannot read is marked FAILED with the reason. */
  private async textFromFile(doc: { id: string; storageKey: string; mimeType: string }) {
    try {
      if (!canExtractText(doc.mimeType)) {
        throw new BadRequestException('Text cannot be read from this file type. Paste it instead');
      }
      if ((await this.storage.size(doc.storageKey)) === null) {
        throw new BadRequestException('The original file is not available. Paste the text instead');
      }
      const text = await extractText(await this.storage.read(doc.storageKey), doc.mimeType);
      if (!text.trim()) {
        throw new BadRequestException('No text found in this file. It may be a scan');
      }
      return text;
    } catch (err) {
      const known = err instanceof BadRequestException;
      if (!known) this.logger.error(`Could not read document ${doc.id}: ${String(err)}`);
      const message = known ? err.message : 'This file could not be read. It may be damaged';
      await this.prisma.document.update({
        where: { id: doc.id },
        data: { status: 'FAILED', errorMessage: message },
      });
      throw new BadRequestException(message);
    }
  }

  async processIndex(workspaceId: string, documentId: string, text: string) {
    try {
      return await this.runIndex(workspaceId, documentId, text);
    } catch (err) {
      await this.prisma.document.updateMany({
        where: { id: documentId, workspaceId },
        data: {
          status: 'FAILED',
          errorMessage: (err instanceof Error ? err.message : 'Indexing failed').slice(0, 500),
        },
      });
      throw err;
    }
  }

  private async runIndex(workspaceId: string, documentId: string, text: string) {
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

    const summaryResult = await this.complete(
      [
        {
          role: 'system',
          content: 'Summarize the document for a busy professional. Use short bullets for key points.',
        },
        { role: 'user', content: text.slice(0, 12_000) },
      ],
      600,
    );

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
      provider: summaryResult.provider,
    });

    return {
      id: updated.id,
      status: updated.status,
      summary: updated.summary,
      keywords: updated.keywords,
      chunkCount: chunks.length,
      notice: summaryResult.notice,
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

    const result = await this.complete(
      [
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
      800,
    );

    await this.usage.recordTokens(workspaceId, result.usage.totalTokens, {
      documentId,
      action: 'ask',
      provider: result.provider,
    });

    return {
      answer: result.content,
      model: result.model,
      provider: result.provider,
      notice: result.notice,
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
    await this.prisma.workspace.updateMany({
      where: { id: workspaceId, storageUsedBytes: { gte: doc.sizeBytes } },
      data: { storageUsedBytes: { decrement: doc.sizeBytes } },
    });
    await this.storage.remove(doc.storageKey).catch((err: unknown) => {
      this.logger.error(`Could not delete file ${doc.storageKey}: ${String(err)}`);
    });
    return { success: true };
  }
}

function isAllowedMime(mimeType: string): boolean {
  return (ALLOWED_UPLOAD_MIME as readonly string[]).includes(mimeType);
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

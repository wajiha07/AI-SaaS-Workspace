import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker, type Job } from 'bullmq';
import IORedis from 'ioredis';

export const QUEUE_DOCUMENT_INDEX = 'document-index';

export type DocumentIndexJob = {
  workspaceId: string;
  documentId: string;
  text: string;
};

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private readonly connection: IORedis;
  readonly documentIndex: Queue<DocumentIndexJob>;

  constructor(config: ConfigService) {
    const redisUrl = config.get<string>('redisUrl') ?? 'redis://localhost:6379';
    this.connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });
    this.documentIndex = new Queue<DocumentIndexJob>(QUEUE_DOCUMENT_INDEX, {
      connection: this.connection.duplicate(),
    });
  }

  async enqueueDocumentIndex(job: DocumentIndexJob) {
    await this.documentIndex.add('index', job, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 100,
      removeOnFail: 50,
    });
    this.logger.log(`Queued document index ${job.documentId}`);
  }

  async ping(): Promise<boolean> {
    try {
      const result = await Promise.race([
        this.connection.ping(),
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('redis ping timed out')), 1500);
        }),
      ]);
      return result === 'PONG';
    } catch {
      return false;
    }
  }

  async onModuleDestroy() {
    await this.documentIndex.close();
    this.connection.disconnect();
  }
}

/** Used by the worker process to process document-index jobs. */
export function createDocumentIndexWorker(
  redisUrl: string,
  handler: (job: Job<DocumentIndexJob>) => Promise<void>,
) {
  return new Worker<DocumentIndexJob>(QUEUE_DOCUMENT_INDEX, handler, {
    connection: new IORedis(redisUrl, { maxRetriesPerRequest: null }),
  });
}

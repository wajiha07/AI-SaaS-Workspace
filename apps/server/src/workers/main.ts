/**
 * BullMQ worker process — document indexing (+ future email/AI jobs).
 */
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from '../app.module';
import { assertProductionConfig } from '../config/production-config';
import { DocumentsService } from '../modules/documents/application/documents.service';
import { createDocumentIndexWorker } from '../common/queue/queue.service';

async function bootstrap() {
  assertProductionConfig();
  const logger = new Logger('Worker');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  const config = app.get(ConfigService);
  const documents = app.get(DocumentsService);
  const redisUrl = config.get<string>('redisUrl') ?? 'redis://localhost:6379';

  const worker = createDocumentIndexWorker(redisUrl, async (job) => {
    logger.log(`Indexing document ${job.data.documentId}`);
    await documents.processIndex(job.data.workspaceId, job.data.documentId, job.data.text);
  });

  worker.on('failed', (job, err) => {
    logger.error(`Job ${job?.id} failed: ${err.message}`);
  });

  logger.log('Worker ready — listening for document-index jobs');

  const shutdown = async () => {
    logger.log('Shutting down worker…');
    await worker.close();
    await app.close();
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown());
  process.on('SIGINT', () => void shutdown());
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});

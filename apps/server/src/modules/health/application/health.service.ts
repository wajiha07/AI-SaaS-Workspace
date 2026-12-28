import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { QueueService } from '../../../common/queue/queue.service';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
  ) {}

  live() {
    return { status: 'ok', service: 'ai-workspace-api' };
  }

  async ready() {
    let database: 'ok' | 'error' = 'ok';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      database = 'error';
    }

    const redis = (await this.queue.ping()) ? 'ok' : 'error';
    const healthy = database === 'ok' && redis === 'ok';

    return {
      status: healthy ? 'ok' : 'degraded',
      checks: { database, redis },
    };
  }
}

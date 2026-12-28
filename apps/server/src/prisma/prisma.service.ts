import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    await this.$connect();
    this.logger.log('Prisma connected');
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Helper for soft-delete aware queries — call sites still pass workspaceId.
   */
  excludeDeleted<T extends { deletedAt?: Date | null }>(rows: T[]): T[] {
    return rows.filter((row) => row.deletedAt == null);
  }
}

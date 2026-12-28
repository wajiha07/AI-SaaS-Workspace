import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { WorkspacesModule } from './modules/workspaces/workspaces.module';
import { BillingModule } from './modules/billing/billing.module';
import { AiChatModule } from './modules/ai-chat/ai-chat.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { ProjectsModule } from './modules/projects/projects.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { SearchModule } from './modules/search/search.module';
import { AdminModule } from './modules/admin/admin.module';
import { AuditModule } from './modules/audit/audit.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { RealtimeModule } from './gateway/realtime.module';
import { QueueModule } from './common/queue/queue.module';
import { PrismaModule } from './prisma/prisma.module';
import { StorageModule } from './common/storage/storage.module';
import { PlanModule } from './common/plan/plan.module';
import { FeatureFlagsModule } from './common/feature-flags/feature-flags.module';
import { TeamsModule } from './modules/teams/teams.module';
import { MessagesModule } from './modules/messages/messages.module';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import configuration from './config/configuration';

/** Candidate .env paths — Turbo may run with cwd = monorepo root or apps/server. */
function resolveEnvFiles(): string[] {
  const candidates = [
    join(process.cwd(), '.env'),
    join(process.cwd(), 'apps/server/.env'),
    join(__dirname, '..', '.env'), // apps/server/.env when running from dist/
    join(__dirname, '..', '..', '.env'), // monorepo root from dist/
    join(__dirname, '..', '..', '..', '.env'), // monorepo root from src/ via nest watch
  ];
  return [...new Set(candidates.filter((p) => existsSync(p)))];
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // Tests set this so a developer's .env (real keys, real database) is never used.
      ignoreEnvFile: process.env.SKIP_DOTENV === 'true',
      load: [configuration],
      envFilePath: resolveEnvFiles(),
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 100,
      },
    ]),
    PrismaModule,
    QueueModule,
    StorageModule,
    PlanModule,
    FeatureFlagsModule,
    HealthModule,
    AuthModule,
    UsersModule,
    WorkspacesModule,
    BillingModule,
    AiChatModule,
    DocumentsModule,
    ProjectsModule,
    NotificationsModule,
    SearchModule,
    AdminModule,
    AuditModule,
    DashboardModule,
    TeamsModule,
    MessagesModule,
    RealtimeModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}

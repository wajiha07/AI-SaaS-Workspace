import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationChannel, NotificationType } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { RealtimeGateway } from '../../../gateway/realtime.gateway';
import { EmailService } from '../../auth/infrastructure/email.service';
import { offsetMeta } from '../../../common/dto/pagination.dto';

export type NotifyInput = {
  userId: string;
  workspaceId?: string;
  type: NotificationType;
  title: string;
  body?: string;
  /** In-app path to open, e.g. `/projects/<id>`. */
  href?: string;
  /** Also email the user, if they allow it. */
  email?: boolean;
};

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly config: ConfigService,
    @Optional() private readonly realtime?: RealtimeGateway,
  ) {}

  async list(userId: string, page = 1, pageSize = 20) {
    const where = { userId };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.notification.count({ where }),
    ]);
    return { items, ...offsetMeta(page, pageSize, total) };
  }

  async markRead(userId: string, notificationId: string) {
    await this.prisma.notification.updateMany({
      where: { id: notificationId, userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { success: true };
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { success: true };
  }

  unreadCount(userId: string) {
    return this.prisma.notification.count({ where: { userId, readAt: null } });
  }

  async getPreferences(userId: string) {
    const existing = await this.prisma.notificationPreference.findUnique({
      where: { userId },
    });
    if (existing) return existing;
    return this.prisma.notificationPreference.create({
      data: { userId },
    });
  }

  async updatePreferences(
    userId: string,
    data: {
      emailEnabled?: boolean;
      pushEnabled?: boolean;
      inAppEnabled?: boolean;
      marketingEnabled?: boolean;
      mutedTypes?: string[];
    },
  ) {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
  }

  /**
   * Tell a user about something. Never throws: a failed notification must not
   * fail the action that caused it.
   */
  async notify(input: NotifyInput): Promise<void> {
    try {
      await this.deliver(input);
    } catch (err) {
      this.logger.error(`Notification failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private async deliver(input: NotifyInput) {
    const prefs = await this.getPreferences(input.userId);
    if (prefs.mutedTypes.includes(input.type)) return;

    if (input.email && prefs.emailEnabled) await this.sendEmail(input);
    if (!prefs.inAppEnabled) return;

    const notification = await this.prisma.notification.create({
      data: {
        userId: input.userId,
        workspaceId: input.workspaceId,
        type: input.type,
        title: input.title,
        body: input.body,
        data: input.href ? { href: input.href } : {},
        channel: NotificationChannel.IN_APP,
      },
    });

    this.realtime?.emitNotification(input.userId, notification);
  }

  private async sendEmail(input: NotifyInput) {
    const user = await this.prisma.user.findFirst({
      where: { id: input.userId, deletedAt: null },
      select: { email: true },
    });
    if (!user) return;
    try {
      await this.email.send({
        to: user.email,
        ...this.email.notificationEmail({
          title: input.title,
          body: input.body,
          link: `${this.config.get<string>('appUrl')}${input.href ?? '/notifications'}`,
        }),
      });
    } catch (err) {
      // The in-app notification should still be created.
      this.logger.error(`Notification email failed: ${String(err)}`);
    }
  }
}

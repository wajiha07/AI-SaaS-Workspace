import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Server, Socket } from 'socket.io';
import { PrismaService } from '../prisma/prisma.service';

type AuthedSocket = Socket & {
  data: { userId?: string; name?: string; workspaceId?: string };
};

@WebSocketGateway({
  namespace: '/realtime',
  cors: { origin: true, credentials: true },
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: AuthedSocket) {
    try {
      const token =
        (client.handshake.auth?.token as string | undefined) ||
        (client.handshake.headers.authorization?.replace(/^Bearer\s+/i, '') as string | undefined);
      if (!token) {
        client.disconnect(true);
        return;
      }
      const payload = await this.jwt.verifyAsync<{ sub: string }>(token, {
        secret: this.config.get<string>('jwt.accessSecret'),
      });
      const user = await this.prisma.user.findFirst({
        where: { id: payload.sub, deletedAt: null },
        select: { id: true, name: true },
      });
      if (!user) {
        client.disconnect(true);
        return;
      }
      client.data.userId = user.id;
      client.data.name = user.name;
      this.logger.debug(`WS connected ${user.id}`);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: AuthedSocket) {
    const workspaceId = client.data.workspaceId;
    const userId = client.data.userId;
    if (workspaceId && userId) {
      client.to(`workspace:${workspaceId}`).emit('presence:leave', {
        userId,
        name: client.data.name,
      });
    }
  }

  @SubscribeMessage('workspace:join')
  async joinWorkspace(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { workspaceId: string },
  ) {
    if (!client.data.userId || !body?.workspaceId) return { ok: false };

    const member = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: body.workspaceId,
          userId: client.data.userId,
        },
      },
    });
    if (!member) return { ok: false, error: 'Not a member' };

    if (client.data.workspaceId) {
      await client.leave(`workspace:${client.data.workspaceId}`);
    }
    client.data.workspaceId = body.workspaceId;
    await client.join(`workspace:${body.workspaceId}`);
    client.to(`workspace:${body.workspaceId}`).emit('presence:join', {
      userId: client.data.userId,
      name: client.data.name,
    });
    return { ok: true };
  }

  @SubscribeMessage('presence:ping')
  ping(@ConnectedSocket() client: AuthedSocket) {
    return {
      ok: true,
      userId: client.data.userId,
      workspaceId: client.data.workspaceId,
    };
  }

  emitToWorkspace(workspaceId: string, event: string, payload: unknown) {
    this.server.to(`workspace:${workspaceId}`).emit(event, payload);
  }

  emitNotification(userId: string, payload: unknown) {
    this.server.to(`user:${userId}`).emit('notification:new', payload);
  }

  @SubscribeMessage('user:subscribe')
  async subscribeUser(@ConnectedSocket() client: AuthedSocket) {
    if (!client.data.userId) return { ok: false };
    await client.join(`user:${client.data.userId}`);
    return { ok: true };
  }

  @SubscribeMessage('typing:start')
  typingStart(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { scope: string; resourceId: string },
  ) {
    if (!client.data.userId || !client.data.workspaceId || !body?.scope || !body?.resourceId) {
      return { ok: false };
    }
    client.to(`workspace:${client.data.workspaceId}`).emit('typing:update', {
      userId: client.data.userId,
      name: client.data.name,
      scope: body.scope,
      resourceId: body.resourceId,
      typing: true,
    });
    return { ok: true };
  }

  @SubscribeMessage('typing:stop')
  typingStop(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { scope: string; resourceId: string },
  ) {
    if (!client.data.userId || !client.data.workspaceId || !body?.scope || !body?.resourceId) {
      return { ok: false };
    }
    client.to(`workspace:${client.data.workspaceId}`).emit('typing:update', {
      userId: client.data.userId,
      name: client.data.name,
      scope: body.scope,
      resourceId: body.resourceId,
      typing: false,
    });
    return { ok: true };
  }

  @SubscribeMessage('project:join')
  async joinProject(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { projectId: string },
  ) {
    if (!client.data.userId || !body?.projectId) return { ok: false };
    await client.join(`project:${body.projectId}`);
    return { ok: true };
  }

  emitToProject(projectId: string, event: string, payload: unknown) {
    this.server.to(`project:${projectId}`).emit(event, payload);
  }
}

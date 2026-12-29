import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Namespace, Socket } from 'socket.io';
import { PrismaService } from '../prisma/prisma.service';

type AuthedSocket = Socket & {
  data: { userId?: string; name?: string; workspaceId?: string };
};

@WebSocketGateway({
  namespace: '/realtime',
  cors: { origin: true, credentials: true },
})
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server!: Namespace;

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Authenticate in middleware so `connect` only fires once `client.data` is set.
   * Clients emit `workspace:join` immediately on connect.
   */
  afterInit(namespace: Namespace) {
    namespace.use((socket, next) => {
      this.authenticate(socket as AuthedSocket).then(
        () => next(),
        () => next(new Error('Unauthorized')),
      );
    });
  }

  private async authenticate(client: AuthedSocket) {
    const token =
      (client.handshake.auth?.token as string | undefined) ||
      client.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!token) throw new Error('Missing token');

    const payload = await this.jwt.verifyAsync<{ sub: string; purpose?: string }>(token, {
      secret: this.config.get<string>('jwt.accessSecret'),
    });
    if (payload.purpose) throw new Error('Not an access token');

    const user = await this.prisma.user.findFirst({
      where: { id: payload.sub, deletedAt: null },
      select: { id: true, name: true },
    });
    if (!user) throw new Error('User not found');

    client.data.userId = user.id;
    client.data.name = user.name;
    this.logger.debug(`WS connected ${user.id}`);
  }

  async handleConnection(client: AuthedSocket) {
    if (client.data.userId) await client.join(`user:${client.data.userId}`);
  }

  async handleDisconnect(client: AuthedSocket) {
    await this.leaveWorkspace(client);
  }

  private async leaveWorkspace(client: AuthedSocket) {
    const { workspaceId, userId, name } = client.data;
    if (!workspaceId || !userId) return;
    client.data.workspaceId = undefined;
    await client.leave(`workspace:${workspaceId}`);
    // One person can have several tabs, and a page can open more than one connection.
    const online = await this.onlineUsers(workspaceId);
    if (!online.some((user) => user.userId === userId)) {
      this.emitToWorkspace(workspaceId, 'presence:leave', { userId, name });
    }
  }

  private async onlineUsers(workspaceId: string) {
    const sockets = await this.server.in(`workspace:${workspaceId}`).fetchSockets();
    const users = new Map<string, { userId: string; name?: string }>();
    for (const { data } of sockets as unknown as AuthedSocket[]) {
      if (data.userId) users.set(data.userId, { userId: data.userId, name: data.name });
    }
    return [...users.values()];
  }

  /** Stops live updates to someone who is no longer a member. */
  async removeFromWorkspace(workspaceId: string, userId: string) {
    for (const socket of [...this.server.sockets.values()] as AuthedSocket[]) {
      if (socket.data.userId !== userId) continue;
      for (const room of [...socket.rooms]) {
        if (room.startsWith('project:')) await socket.leave(room);
      }
      if (socket.data.workspaceId === workspaceId) await this.leaveWorkspace(socket);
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

    if (client.data.workspaceId !== body.workspaceId) await this.leaveWorkspace(client);
    client.data.workspaceId = body.workspaceId;
    await client.join(`workspace:${body.workspaceId}`);
    client.to(`workspace:${body.workspaceId}`).emit('presence:join', {
      userId: client.data.userId,
      name: client.data.name,
    });
    return { ok: true, online: await this.onlineUsers(body.workspaceId) };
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

  /** Emit to specific users' personal rooms (joined via `user:subscribe`). */
  emitToUsers(userIds: string[], event: string, payload: unknown) {
    if (userIds.length === 0) return;
    this.server.to(userIds.map((id) => `user:${id}`)).emit(event, payload);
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

    const project = await this.prisma.project.findFirst({
      where: {
        id: body.projectId,
        deletedAt: null,
        workspace: { deletedAt: null, members: { some: { userId: client.data.userId } } },
      },
      select: { id: true },
    });
    if (!project) return { ok: false, error: 'Not a member' };

    await client.join(`project:${body.projectId}`);
    return { ok: true };
  }

  emitToProject(projectId: string, event: string, payload: unknown) {
    this.server.to(`project:${projectId}`).emit(event, payload);
  }
}

import type { RealtimeGateway } from '../../../gateway/realtime.gateway';
import type { PrismaService } from '../../../prisma/prisma.service';
import type { ActivityLogService } from '../../audit/application/activity-log.service';
import { MessagesService } from './messages.service';

function setup(channel: { isPrivate: boolean } | null) {
  const findFirst = jest.fn(async () => channel);
  const realtime = { emitToWorkspace: jest.fn(), emitToUsers: jest.fn() };
  const service = new MessagesService(
    {
      channel: { findFirst },
      channelMember: { findMany: async () => [{ userId: 'u1' }] },
      message: { create: async () => ({ id: 'm1' }) },
    } as unknown as PrismaService,
    { record: jest.fn() } as unknown as ActivityLogService,
    realtime as unknown as RealtimeGateway,
  );
  return { service, findFirst, realtime };
}

describe('MessagesService private channels', () => {
  it('limits channel access to public channels or members', async () => {
    const { service, findFirst } = setup(null);
    await expect(service.listMessages('w', 'c', 'outsider', {})).rejects.toThrow('Channel not found');
    expect(findFirst).toHaveBeenCalledWith({
      where: expect.objectContaining({
        OR: [{ isPrivate: false }, { members: { some: { userId: 'outsider' } } }],
      }),
    });
  });

  it('sends private messages to members only', async () => {
    const { service, realtime } = setup({ isPrivate: true });
    await service.postMessage('w', 'c', 'u1', { body: 'hi' });
    expect(realtime.emitToWorkspace).not.toHaveBeenCalled();
    expect(realtime.emitToUsers).toHaveBeenCalledWith(['u1'], 'message:created', expect.anything());
  });

  it('broadcasts public messages to the workspace', async () => {
    const { service, realtime } = setup({ isPrivate: false });
    await service.postMessage('w', 'c', 'u1', { body: 'hi' });
    expect(realtime.emitToWorkspace).toHaveBeenCalled();
  });
});

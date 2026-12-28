import type { ConfigService } from '@nestjs/config';
import type { PlanLimitsService } from '../../../common/plan/plan-limits.service';
import type { PrismaService } from '../../../prisma/prisma.service';
import type { EmailService } from '../../auth/infrastructure/email.service';
import type { NotificationsService } from '../../notifications/application/notifications.service';
import { WorkspacesService } from './workspaces.service';

function setup(memberRole: string, owners = 2) {
  const update = jest.fn(async () => ({}));
  const prisma = {
    workspaceMember: {
      findUnique: async () => ({ role: memberRole }),
      count: async () => owners,
      update,
    },
  } as unknown as PrismaService;
  const service = new WorkspacesService(
    prisma,
    {} as ConfigService,
    {} as EmailService,
    {} as NotificationsService,
    {} as PlanLimitsService,
  );
  return { service, update };
}

describe('WorkspacesService.updateMemberRole', () => {
  it('stops a manager from granting owner', async () => {
    const { service, update } = setup('MANAGER');
    await expect(
      service.updateMemberRole('w', 'u', { role: 'OWNER' }, 'MANAGER'),
    ).rejects.toThrow('Only an owner');
    expect(update).not.toHaveBeenCalled();
  });

  it('stops a manager from demoting an owner', async () => {
    const { service } = setup('OWNER');
    await expect(
      service.updateMemberRole('w', 'u', { role: 'GUEST' }, 'MANAGER'),
    ).rejects.toThrow('Only an owner');
  });

  it('lets a manager change non-owner roles and an owner grant owner', async () => {
    const { service, update } = setup('MEMBER');
    await service.updateMemberRole('w', 'u', { role: 'GUEST' }, 'MANAGER');
    await service.updateMemberRole('w', 'u', { role: 'OWNER' }, 'OWNER');
    expect(update).toHaveBeenCalledTimes(2);
  });
});

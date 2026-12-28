import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../../../prisma/prisma.service';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  const user = { id: 'u1', email: 'a@b.c', name: 'A', platformRole: 'USER' };
  const strategy = new JwtStrategy(
    { get: () => 'x'.repeat(32) } as unknown as ConfigService,
    { user: { findFirst: async () => user } } as unknown as PrismaService,
  );

  it('accepts an access token', async () => {
    await expect(strategy.validate({ sub: 'u1', email: 'a@b.c' })).resolves.toEqual(user);
  });

  it('rejects a 2FA challenge token', async () => {
    await expect(
      strategy.validate({ sub: 'u1', email: 'a@b.c', purpose: '2fa' }),
    ).rejects.toThrow('Not an access token');
  });
});

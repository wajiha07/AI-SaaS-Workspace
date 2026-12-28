import type { PrismaService } from '../../prisma/prisma.service';
import { FeatureFlagsService, rolloutBucket } from './feature-flags.service';

function serviceWith(flag: { enabled: boolean; rolloutPct: number } | null) {
  return new FeatureFlagsService({
    featureFlag: { findUnique: async () => flag },
  } as unknown as PrismaService);
}

describe('FeatureFlagsService', () => {
  it('uses the fallback only when the flag does not exist', async () => {
    expect(await serviceWith(null).isEnabled('f', 'w', true)).toBe(true);
    expect(await serviceWith({ enabled: false, rolloutPct: 100 }).isEnabled('f', 'w', true)).toBe(
      false,
    );
  });

  it('covers nobody at 0% and everybody at 100%', async () => {
    for (let i = 0; i < 200; i++) {
      expect(await serviceWith({ enabled: true, rolloutPct: 0 }).isEnabled('f', `${i}`, true)).toBe(
        false,
      );
      expect(
        await serviceWith({ enabled: true, rolloutPct: 100 }).isEnabled('f', `${i}`, false),
      ).toBe(true);
    }
  });

  it('gives a subject the same bucket each time and spreads subjects out', () => {
    expect(rolloutBucket('f', 'a')).toBe(rolloutBucket('f', 'a'));
    const below50 = Array.from({ length: 1000 }, (_, i) => rolloutBucket('f', `${i}`)).filter(
      (b) => b < 50,
    ).length;
    expect(below50).toBeGreaterThan(400);
    expect(below50).toBeLessThan(600);
  });
});

import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';

export const FEATURE_FLAGS = {
  AI_STREAMING: 'ai.streaming',
} as const;

@Injectable()
export class FeatureFlagsService {
  constructor(private readonly prisma: PrismaService) {}

  /** `subjectId` keeps a percentage rollout stable for the same workspace or user. */
  async isEnabled(key: string, subjectId: string, fallback: boolean): Promise<boolean> {
    const flag = await this.prisma.featureFlag.findUnique({ where: { key } });
    if (!flag) return fallback;
    return flag.enabled && rolloutBucket(key, subjectId) < flag.rolloutPct;
  }
}

/** Deterministic bucket in [0, 100). */
export function rolloutBucket(key: string, subjectId: string): number {
  return createHash('sha256').update(`${key}:${subjectId}`).digest().readUInt32BE(0) % 100;
}

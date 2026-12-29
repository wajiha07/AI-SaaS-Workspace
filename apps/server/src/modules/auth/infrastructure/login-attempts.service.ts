import { HttpException, HttpStatus, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import IORedis from 'ioredis';
import { hashToken } from '../../../common/utils/crypto.util';

export const MAX_ATTEMPTS = 10;
export const WINDOW_SECONDS = 15 * 60;

type Kind = 'password' | '2fa';

/**
 * Limits guesses per account. The request rate limit is per IP address, so it
 * does not stop guessing one account's password from many addresses.
 */
@Injectable()
export class LoginAttemptsService implements OnModuleDestroy {
  private readonly logger = new Logger(LoginAttemptsService.name);
  private readonly redis: IORedis;

  constructor(config: ConfigService) {
    this.redis = new IORedis(config.get<string>('redisUrl') ?? 'redis://localhost:6379', {
      maxRetriesPerRequest: 1,
      commandTimeout: 2000,
    });
    this.redis.on('error', (err) => this.logger.warn(`Redis: ${err.message}`));
  }

  /**
   * Call before checking the password or code: counting first means parallel
   * guesses cannot slip past the limit. Unknown accounts are counted too, so a
   * lock does not reveal which emails exist.
   */
  async start(kind: Kind, account: string): Promise<void> {
    let count: number;
    try {
      const result = await this.redis
        .multi()
        .set(this.key(kind, account), 0, 'EX', WINDOW_SECONDS, 'NX')
        .incr(this.key(kind, account))
        .exec();
      count = Number(result?.[1]?.[1] ?? 0);
    } catch (err) {
      // The per-IP limit still applies; a Redis outage should not lock everyone out.
      this.logger.error(`Login attempts not counted: ${String(err)}`);
      return;
    }
    if (count > MAX_ATTEMPTS) {
      throw new HttpException(
        kind === 'password'
          ? 'Too many failed attempts. Reset your password or try again in 15 minutes'
          : 'Too many failed attempts. Try again in 15 minutes',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  async clear(kind: Kind, account: string): Promise<void> {
    await this.redis.del(this.key(kind, account)).catch(() => undefined);
  }

  onModuleDestroy() {
    this.redis.disconnect();
  }

  private key(kind: Kind, account: string) {
    return `login-attempts:${kind}:${hashToken(account.trim().toLowerCase())}`;
  }
}

import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  mixin,
  Type,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export function OAuthConfiguredGuard(provider: 'google' | 'github'): Type<CanActivate> {
  @Injectable()
  class Guard implements CanActivate {
    constructor(private readonly config: ConfigService) {}

    canActivate(_context: ExecutionContext): boolean {
      const id = this.config.get<string>(`oauth.${provider}.clientId`);
      const secret = this.config.get<string>(`oauth.${provider}.clientSecret`);
      if (!id || !secret) {
        throw new ServiceUnavailableException(
          `${provider} OAuth is not configured. Set client ID/secret in .env`,
        );
      }
      return true;
    }
  }
  return mixin(Guard);
}

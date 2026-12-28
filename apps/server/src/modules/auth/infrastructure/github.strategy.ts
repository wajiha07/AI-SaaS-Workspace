import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { OAuthProvider } from '@prisma/client';
import { Strategy, type Profile } from 'passport-github2';

@Injectable()
export class GitHubStrategy extends PassportStrategy(Strategy, 'github') {
  constructor(config: ConfigService) {
    const clientID = config.get<string>('oauth.github.clientId') || 'unused';
    const clientSecret = config.get<string>('oauth.github.clientSecret') || 'unused';
    const callbackURL =
      config.get<string>('oauth.github.callbackUrl') ||
      'http://localhost:4000/api/v1/auth/github/callback';

    super({
      clientID,
      clientSecret,
      callbackURL,
      scope: ['user:email'],
    });
  }

  validate(
    accessToken: string,
    refreshToken: string,
    profile: Profile,
    done: (err: Error | null, user?: unknown) => void,
  ) {
    const email =
      profile.emails?.[0]?.value ||
      (profile.username ? `${profile.username}@users.noreply.github.com` : undefined);

    if (!email) {
      return done(new Error('GitHub account has no email'));
    }

    done(null, {
      provider: OAuthProvider.GITHUB,
      providerAccountId: profile.id,
      email,
      name: profile.displayName || profile.username || email.split('@')[0],
      avatarUrl: profile.photos?.[0]?.value,
      accessToken,
      refreshToken,
    });
  }
}

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { OAuthProvider } from '@prisma/client';
import { Strategy, type Profile, type VerifyCallback } from 'passport-google-oauth20';

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(config: ConfigService) {
    const clientID = config.get<string>('oauth.google.clientId') || 'unused';
    const clientSecret = config.get<string>('oauth.google.clientSecret') || 'unused';
    const callbackURL =
      config.get<string>('oauth.google.callbackUrl') ||
      'http://localhost:4000/api/v1/auth/google/callback';

    super({
      clientID,
      clientSecret,
      callbackURL,
      scope: ['email', 'profile'],
    });
  }

  validate(
    accessToken: string,
    refreshToken: string,
    profile: Profile,
    done: VerifyCallback,
  ) {
    // Accounts are linked by email, so only a verified address is safe to use.
    const email = profile.emails?.find((e) => e.verified)?.value;
    if (!email) {
      return done(new UnauthorizedException('Google account has no verified email'), undefined);
    }

    done(null, {
      provider: OAuthProvider.GOOGLE,
      providerAccountId: profile.id,
      email,
      name: profile.displayName || email.split('@')[0],
      avatarUrl: profile.photos?.[0]?.value,
      accessToken,
      refreshToken,
    });
  }
}

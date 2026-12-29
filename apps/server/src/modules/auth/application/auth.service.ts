import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { OAuthProvider } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { authenticator as otplibAuthenticator } from 'otplib';
import * as QRCode from 'qrcode';
import { randomUUID } from 'crypto';
import { AuthRepository } from '../infrastructure/auth.repository';
import { EmailService } from '../infrastructure/email.service';
import { LoginAttemptsService } from '../infrastructure/login-attempts.service';
import {
  generateToken,
  hashToken,
  parseDurationToMs,
  toPublicUser,
} from '../../../common/utils/crypto.util';
import type {
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  TwoFactorCodeDto,
  TwoFactorLoginDto,
  VerifyEmailDto,
} from '../presentation/dto/auth.dto';

export interface OAuthProfile {
  provider: OAuthProvider;
  providerAccountId: string;
  email: string;
  name: string;
  avatarUrl?: string;
  accessToken?: string;
  refreshToken?: string;
}

/**
 * Also accepts the code just before and just after the current one: a code can
 * expire while it is being sent, and phone clocks drift.
 */
const authenticator = otplibAuthenticator.clone({ window: 1 });

@Injectable()
export class AuthService {
  constructor(
    private readonly authRepo: AuthRepository,
    private readonly email: EmailService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly attempts: LoginAttemptsService,
  ) {}

  async register(dto: RegisterDto, meta?: { ip?: string; userAgent?: string }) {
    const existing = await this.authRepo.findByEmail(dto.email);
    if (existing) throw new ConflictException('Email already registered');

    const rounds = this.config.get<number>('bcryptRounds') ?? 12;
    const passwordHash = await bcrypt.hash(dto.password, rounds);
    const user = await this.authRepo.createUser({
      email: dto.email,
      name: dto.name,
      passwordHash,
    });

    await this.sendVerificationEmail(user.id, user.email);
    const tokens = await this.issueTokens(user.id, user.email, meta);
    return { user: toPublicUser(user), ...tokens };
  }

  async login(dto: LoginDto, meta?: { ip?: string; userAgent?: string }) {
    await this.attempts.start('password', dto.email);
    const user = await this.authRepo.findByEmail(dto.email);
    if (!user?.passwordHash) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('Invalid credentials');
    await this.attempts.clear('password', dto.email);
    if (user.deletedAt) throw new UnauthorizedException('Account disabled');

    if (user.twoFactorEnabled) {
      if (!dto.totpCode) {
        return this.twoFactorChallenge(user.id);
      }
      await this.checkTotp(user, dto.totpCode);
    }

    await this.authRepo.touchLogin(user.id);
    const tokens = await this.issueTokens(user.id, user.email, meta);
    return { user: toPublicUser(user), ...tokens };
  }

  async completeTwoFactorLogin(dto: TwoFactorLoginDto, meta?: { ip?: string; userAgent?: string }) {
    let payload: { sub: string; purpose?: string };
    try {
      payload = await this.jwt.verifyAsync(dto.challengeToken, {
        secret: this.config.get<string>('jwt.accessSecret') || 'dev-access-secret-change-me-32chars',
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired 2FA challenge');
    }
    if (payload.purpose !== '2fa') throw new UnauthorizedException('Invalid challenge');

    const user = await this.authRepo.findById(payload.sub);
    if (!user?.twoFactorEnabled || !user.twoFactorSecret) {
      throw new UnauthorizedException('2FA not enabled');
    }
    await this.checkTotp(user, dto.code);
    await this.authRepo.touchLogin(user.id);
    const tokens = await this.issueTokens(user.id, user.email, meta);
    return { user: toPublicUser(user), ...tokens };
  }

  async refresh(refreshToken: string, meta?: { ip?: string; userAgent?: string }) {
    const refreshTokenHash = hashToken(refreshToken);
    const session = await this.authRepo.findSessionByHash(refreshTokenHash);

    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      if (session?.tokenFamily) {
        await this.authRepo.revokeTokenFamily(session.tokenFamily);
      }
      throw new UnauthorizedException('Invalid refresh token');
    }

    await this.authRepo.revokeSession(session.id);
    if (session.user.deletedAt) throw new UnauthorizedException('Account disabled');

    const tokens = await this.issueTokens(session.userId, session.user.email, {
      ...meta,
      tokenFamily: session.tokenFamily,
      deviceId: session.deviceId ?? undefined,
    });

    return { user: toPublicUser(session.user), ...tokens };
  }

  async logout(refreshToken?: string) {
    if (!refreshToken) return { success: true };
    const session = await this.authRepo.findSessionByHash(hashToken(refreshToken));
    if (session && !session.revokedAt) {
      await this.authRepo.revokeSession(session.id);
    }
    return { success: true };
  }

  async me(userId: string) {
    const user = await this.authRepo.findById(userId);
    if (!user) throw new UnauthorizedException();
    return toPublicUser(user);
  }

  async sendVerificationEmail(userId: string, email?: string) {
    const user = email
      ? { id: userId, email }
      : await this.authRepo.findById(userId);
    if (!user) throw new UnauthorizedException();

    const token = generateToken();
    await this.authRepo.createEmailVerificationToken(
      user.id,
      hashToken(token),
      new Date(Date.now() + 24 * 60 * 60 * 1000),
    );

    const appUrl = this.config.get<string>('appUrl') ?? 'http://localhost:3001';
    const content = this.email.verificationEmail(appUrl, token);
    await this.email.send({ to: user.email, ...content });

    return {
      success: true,
      // Dev convenience when Resend is not configured
      ...this.devOnlyToken(token),
    };
  }

  async verifyEmail(dto: VerifyEmailDto) {
    const record = await this.authRepo.findEmailVerificationToken(hashToken(dto.token));
    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired verification token');
    }
    await this.authRepo.markEmailVerified(record.userId, record.id);
    return { success: true, emailVerified: true };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.authRepo.findByEmail(dto.email);
    // Always succeed to avoid email enumeration
    if (!user || user.deletedAt) return { success: true };

    const token = generateToken();
    await this.authRepo.createPasswordResetToken(
      user.id,
      hashToken(token),
      new Date(Date.now() + 60 * 60 * 1000),
    );

    const appUrl = this.config.get<string>('appUrl') ?? 'http://localhost:3001';
    const content = this.email.passwordResetEmail(appUrl, token);
    await this.email.send({ to: user.email, ...content });

    return {
      success: true,
      ...this.devOnlyToken(token),
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const record = await this.authRepo.findPasswordResetToken(hashToken(dto.token));
    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    const rounds = this.config.get<number>('bcryptRounds') ?? 12;
    const passwordHash = await bcrypt.hash(dto.password, rounds);
    await this.authRepo.consumePasswordReset(record.id, record.userId, passwordHash);
    const user = await this.authRepo.findById(record.userId);
    if (user) await this.attempts.clear('password', user.email);
    return { success: true };
  }

  async setupTwoFactor(userId: string) {
    const user = await this.authRepo.findById(userId);
    if (!user) throw new UnauthorizedException();
    // Setup replaces the secret; without this it would switch 2FA off with no code.
    if (user.twoFactorEnabled) throw new BadRequestException('2FA is already enabled');

    const appName = this.config.get<string>('totpAppName') ?? 'AI Workspace Pro';
    const secret = authenticator.generateSecret();
    await this.authRepo.setTwoFactorSecret(userId, secret);

    const otpauth = authenticator.keyuri(user.email, appName, secret);
    const qrCodeDataUrl = await QRCode.toDataURL(otpauth);

    return { secret, otpauth, qrCodeDataUrl };
  }

  async enableTwoFactor(userId: string, dto: TwoFactorCodeDto) {
    const user = await this.authRepo.findById(userId);
    if (!user?.twoFactorSecret) {
      throw new BadRequestException('Call /auth/2fa/setup first');
    }
    this.assertTotp(user.twoFactorSecret, dto.code);
    await this.authRepo.enableTwoFactor(userId);
    return { success: true, twoFactorEnabled: true };
  }

  async disableTwoFactor(userId: string, dto: TwoFactorCodeDto) {
    const user = await this.authRepo.findById(userId);
    if (!user?.twoFactorEnabled || !user.twoFactorSecret) {
      throw new BadRequestException('2FA is not enabled');
    }
    await this.checkTotp(user, dto.code);
    await this.authRepo.disableTwoFactor(userId);
    return { success: true, twoFactorEnabled: false };
  }

  /** Which OAuth buttons the login page should show. */
  oauthProviders() {
    const configured = (provider: string) =>
      Boolean(
        this.config.get<string>(`oauth.${provider}.clientId`) &&
          this.config.get<string>(`oauth.${provider}.clientSecret`),
      );
    return { google: configured('google'), github: configured('github') };
  }

  async listSessions(userId: string, currentRefreshToken?: string) {
    const currentHash = currentRefreshToken ? hashToken(currentRefreshToken) : null;
    const sessions = await this.authRepo.listSessions(userId);
    return sessions.map((s) => ({
      id: s.id,
      current: s.refreshTokenHash === currentHash,
      ipAddress: s.ipAddress,
      userAgent: s.userAgent,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
      device: s.device
        ? {
            id: s.device.id,
            name: s.device.name,
            os: s.device.os,
            browser: s.device.browser,
          }
        : null,
    }));
  }

  async revokeSession(userId: string, sessionId: string) {
    const sessions = await this.authRepo.listSessions(userId);
    const session = sessions.find((s) => s.id === sessionId);
    if (!session) throw new BadRequestException('Session not found');
    await this.authRepo.revokeSession(sessionId);
    return { success: true };
  }

  async logoutAll(userId: string) {
    await this.authRepo.revokeAllUserSessions(userId);
    return { success: true };
  }

  async listDevices(userId: string) {
    return this.authRepo.listDevices(userId);
  }

  async revokeDevice(userId: string, deviceId: string) {
    await this.authRepo.revokeDevice(userId, deviceId);
    return { success: true };
  }

  async loginWithOAuth(profile: OAuthProfile, meta?: { ip?: string; userAgent?: string }) {
    const existingAccount = await this.authRepo.findOAuthAccount(
      profile.provider,
      profile.providerAccountId,
    );

    let user = existingAccount?.user ?? null;

    if (!user) {
      const byEmail = await this.authRepo.findByEmail(profile.email);
      if (byEmail) {
        user = byEmail.emailVerifiedAt
          ? byEmail
          : await this.authRepo.claimUnverifiedAccount(byEmail.id);
        await this.authRepo.linkOAuthAccount({
          userId: user.id,
          provider: profile.provider,
          providerAccountId: profile.providerAccountId,
          accessToken: profile.accessToken,
          refreshToken: profile.refreshToken,
        });
      } else {
        user = await this.authRepo.createUser({
          email: profile.email,
          name: profile.name,
          emailVerifiedAt: new Date(),
        });
        await this.authRepo.linkOAuthAccount({
          userId: user.id,
          provider: profile.provider,
          providerAccountId: profile.providerAccountId,
          accessToken: profile.accessToken,
          refreshToken: profile.refreshToken,
        });
      }
    }

    if (user.deletedAt) throw new UnauthorizedException('Account disabled');
    if (user.twoFactorEnabled) return this.twoFactorChallenge(user.id);
    await this.authRepo.touchLogin(user.id);
    const tokens = await this.issueTokens(user.id, user.email, meta);
    return { user: toPublicUser(user), ...tokens };
  }

  private async twoFactorChallenge(userId: string) {
    const challengeToken = await this.jwt.signAsync(
      { sub: userId, purpose: '2fa' },
      {
        secret: this.config.get<string>('jwt.accessSecret') || 'dev-access-secret-change-me-32chars',
        expiresIn: '5m',
      },
    );
    return { requires2fa: true as const, challengeToken };
  }

  private async checkTotp(user: { id: string; twoFactorSecret: string | null }, code: string) {
    await this.attempts.start('2fa', user.id);
    this.assertTotp(user.twoFactorSecret, code);
    await this.attempts.clear('2fa', user.id);
  }

  private assertTotp(secret: string | null | undefined, code: string) {
    if (!secret || !authenticator.check(code, secret)) {
      throw new UnauthorizedException('Invalid 2FA code');
    }
  }

  private async issueTokens(
    userId: string,
    email: string,
    meta?: {
      ip?: string;
      userAgent?: string;
      tokenFamily?: string;
      deviceId?: string;
    },
  ) {
    const accessTtl = this.config.get<string>('jwt.accessTtl') ?? '15m';
    const refreshTtl = this.config.get<string>('jwt.refreshTtl') ?? '7d';
    const accessSecret =
      this.config.get<string>('jwt.accessSecret') || 'dev-access-secret-change-me-32chars';

    const accessToken = await this.jwt.signAsync(
      { sub: userId, email },
      { secret: accessSecret, expiresIn: accessTtl },
    );

    let deviceId = meta?.deviceId;
    if (!deviceId && meta?.userAgent) {
      const device = await this.authRepo.upsertDevice({
        userId,
        name: meta.userAgent.slice(0, 120),
        browser: meta.userAgent.slice(0, 80),
      });
      deviceId = device.id;
    }

    const refreshToken = generateToken(48);
    const tokenFamily = meta?.tokenFamily ?? randomUUID();
    const expiresAt = new Date(Date.now() + parseDurationToMs(refreshTtl));

    await this.authRepo.createSession({
      userId,
      refreshTokenHash: hashToken(refreshToken),
      tokenFamily,
      deviceId,
      ipAddress: meta?.ip,
      userAgent: meta?.userAgent,
      expiresAt,
    });

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer' as const,
      expiresIn: parseDurationToMs(accessTtl) / 1000,
    };
  }

  /** Local development only, and only when outbound email is not configured. */
  private devOnlyToken(token: string) {
    if (process.env.NODE_ENV === 'production') return {};
    if (this.config.get<string>('resend.apiKey')) return {};
    return { devToken: token };
  }
}

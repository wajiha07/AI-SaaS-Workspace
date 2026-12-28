import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService, type OAuthProfile } from '../application/auth.service';
import {
  ForgotPasswordDto,
  LoginDto,
  RefreshDto,
  RegisterDto,
  ResetPasswordDto,
  TwoFactorCodeDto,
  TwoFactorLoginDto,
  VerifyEmailDto,
} from './dto/auth.dto';
import { Public } from '../../../common/decorators/public.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { OAuthConfiguredGuard } from '../../../common/guards/oauth-configured.guard';
import type { AuthUser } from '../../../common/types/auth-user';

const REFRESH_COOKIE = 'awp_refresh';

@ApiTags('auth')
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.register(dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setRefreshCookie(res, result.refreshToken);
    return result;
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    if ('requires2fa' in result) return result;
    this.setRefreshCookie(res, result.refreshToken);
    return result;
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('2fa/challenge')
  async twoFactorChallenge(
    @Body() dto: TwoFactorLoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.completeTwoFactorLogin(dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setRefreshCookie(res, result.refreshToken);
    return result;
  }

  @Public()
  @Post('refresh')
  async refresh(
    @Body() dto: RefreshDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = dto.refreshToken || req.cookies?.[REFRESH_COOKIE];
    if (!token) throw new UnauthorizedException('Refresh token required');
    const result = await this.auth.refresh(token, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setRefreshCookie(res, result.refreshToken);
    return result;
  }

  @Post('logout')
  async logout(
    @Body() dto: RefreshDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = dto.refreshToken || req.cookies?.[REFRESH_COOKIE];
    await this.auth.logout(token);
    res.clearCookie(REFRESH_COOKIE, { path: '/' });
    return { success: true };
  }

  @ApiBearerAuth()
  @Post('logout-all')
  logoutAll(@CurrentUser() user: AuthUser) {
    return this.auth.logoutAll(user.id);
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  @ApiBearerAuth()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('verify-email/send')
  sendVerification(@CurrentUser() user: AuthUser) {
    return this.auth.sendVerificationEmail(user.id);
  }

  @Public()
  @Post('verify-email')
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.auth.verifyEmail(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto);
  }

  @Public()
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }

  @ApiBearerAuth()
  @Post('2fa/setup')
  setup2fa(@CurrentUser() user: AuthUser) {
    return this.auth.setupTwoFactor(user.id);
  }

  @ApiBearerAuth()
  @Post('2fa/enable')
  enable2fa(@CurrentUser() user: AuthUser, @Body() dto: TwoFactorCodeDto) {
    return this.auth.enableTwoFactor(user.id, dto);
  }

  @ApiBearerAuth()
  @Post('2fa/disable')
  disable2fa(@CurrentUser() user: AuthUser, @Body() dto: TwoFactorCodeDto) {
    return this.auth.disableTwoFactor(user.id, dto);
  }

  @ApiBearerAuth()
  @Get('sessions')
  sessions(@CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.auth.listSessions(user.id, req.cookies?.[REFRESH_COOKIE]);
  }

  @ApiBearerAuth()
  @Delete('sessions/:sessionId')
  revokeSession(@CurrentUser() user: AuthUser, @Param('sessionId') sessionId: string) {
    return this.auth.revokeSession(user.id, sessionId);
  }

  @ApiBearerAuth()
  @Get('devices')
  devices(@CurrentUser() user: AuthUser) {
    return this.auth.listDevices(user.id);
  }

  @ApiBearerAuth()
  @Delete('devices/:deviceId')
  revokeDevice(@CurrentUser() user: AuthUser, @Param('deviceId') deviceId: string) {
    return this.auth.revokeDevice(user.id, deviceId);
  }

  @Public()
  @Get('providers')
  providers() {
    return this.auth.oauthProviders();
  }

  @Public()
  @Get('google')
  @UseGuards(OAuthConfiguredGuard('google'), AuthGuard('google'))
  googleAuth() {
    return;
  }

  @Public()
  @Get('google/callback')
  @UseGuards(OAuthConfiguredGuard('google'), AuthGuard('google'))
  async googleCallback(@Req() req: Request, @Res() res: Response) {
    const result = await this.auth.loginWithOAuth(req.user as OAuthProfile, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return this.finishOAuth(res, result);
  }

  @Public()
  @Get('github')
  @UseGuards(OAuthConfiguredGuard('github'), AuthGuard('github'))
  githubAuth() {
    return;
  }

  @Public()
  @Get('github/callback')
  @UseGuards(OAuthConfiguredGuard('github'), AuthGuard('github'))
  async githubCallback(@Req() req: Request, @Res() res: Response) {
    const result = await this.auth.loginWithOAuth(req.user as OAuthProfile, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return this.finishOAuth(res, result);
  }

  /** The web app exchanges the refresh cookie for an access token, so none goes in the URL. */
  private finishOAuth(res: Response, result: Awaited<ReturnType<AuthService['loginWithOAuth']>>) {
    const appUrl = this.config.get<string>('appUrl');
    if ('requires2fa' in result) {
      // A fragment is never sent to servers or in the Referer header.
      return res.redirect(`${appUrl}/login#challenge=${result.challengeToken}`);
    }
    this.setRefreshCookie(res, result.refreshToken);
    return res.redirect(`${appUrl}/login?oauth=1`);
  }

  private setRefreshCookie(res: Response, refreshToken: string) {
    res.cookie(REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }
}

import { Body, Controller, Get, HttpCode, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import { adminMfaSchema, demoLoginSchema, registerSchema, requestOtpSchema, verifyOtpSchema, passwordSignInSchema, setPasswordSchema, resetPasswordSchema, verifySetupCodeSchema, type OtpSignInResult, type PasswordSignInResult, type RegisterResult, type RequestOtpResult } from '@radar/contracts';
import type { Response } from 'express';
import type { z } from 'zod';
import { clientIp, CurrentUser, Public, type RadarRequest, type SessionUser } from '../../core/http.js';
import { AuditService } from '../audit/audit.service.js';
import { PrismaService } from '../../core/prisma.service.js';
import { PasswordService } from './password.service.js';
import { OtpService } from './otp.service.js';
import { RegistrationService } from './registration.service.js';
import { SESSION_COOKIE, SessionService, type SessionAuthMethod } from './session.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly otp: OtpService,
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly registration: RegistrationService,
    private readonly passwords: PasswordService,
  ) {}

  private async startSession(userId: string, req: RadarRequest, res: Response, method: SessionAuthMethod = 'otp', expectedPasswordHash?: string) {
    const { token, sessionId } = await this.sessions.create(userId, { ip: clientIp(req), userAgent: req.headers['user-agent'] ?? null }, method, expectedPasswordHash);
    res.cookie(SESSION_COOKIE, token, this.sessions.cookieOptions());
    return sessionId;
  }

  @Public()
  @Post('otp/request')
  @HttpCode(200)
  request(
    @Body({ schema: requestOtpSchema }) body: z.output<typeof requestOtpSchema>,
    @Req() req: RadarRequest,
  ): Promise<RequestOtpResult> {
    return this.otp.request(body.mobile, clientIp(req), body.purpose);
  }

  @Public()
  @Post('otp/verify')
  @HttpCode(200)
  async verify(
    @Body({ schema: verifyOtpSchema }) body: z.output<typeof verifyOtpSchema>,
    @Req() req: RadarRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<OtpSignInResult> {
    const ip = clientIp(req);
    const valid = await this.otp.verify(body.mobile, body.code);
    const user = valid
      ? await this.prisma.client.user.findUnique({ where: { mobile: body.mobile }, select: { id: true, status: true } })
      : null;
    if (!user || user.status !== 'active') {
      await this.audit.record({ action: 'auth.sign_in_failed', data: { mobile: body.mobile }, ip });
      // Same message whether the code or the account is wrong.
      throw new UnauthorizedException('کد وارد‌شده درست نیست.');
    }
    if (await this.passwords.requiresPasswordMfa(user.id)) {
      return { ok: false, requiresPassword: true, proof: await this.passwords.issueMfaProof(user.id, body.mobile) };
    }
    const sessionId = await this.startSession(user.id, req, res);
    await this.audit.record({ actorId: user.id, action: 'user.signed_in', entityType: 'session', entityId: sessionId, ip });
    return { ok: true };
  }

  /**
   * Company sign-up, finished with the code sent by `otp/request` (purpose `register`).
   * A number that already has an account is signed in unchanged (`created: false`);
   * the code proves the person holds the number, so this reveals nothing to strangers.
   */
  @Public()
  @Post('register')
  @HttpCode(200)
  async register(
    @Body({ schema: registerSchema }) body: z.output<typeof registerSchema>,
    @Req() req: RadarRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<RegisterResult> {
    const ip = clientIp(req);
    const valid = await this.otp.verify(body.mobile, body.code, 'register');
    const outcome = valid ? await this.registration.register(body) : null;
    if (!outcome || outcome.kind === 'inactive') {
      await this.audit.record({ action: 'auth.sign_up_failed', data: { mobile: body.mobile }, ip });
      throw new UnauthorizedException('کد وارد‌شده درست نیست.');
    }
    if (await this.passwords.requiresPasswordMfa(outcome.userId)) {
      throw new UnauthorizedException('برای حساب مدیر، از ورود با رمز عبور و کد پیامکی استفاده کنید.');
    }
    const sessionId = await this.startSession(outcome.userId, req, res);
    if (outcome.kind === 'created') {
      await this.audit.record({ actorId: outcome.userId, action: 'user.registered', entityType: 'company', entityId: outcome.companyId, ip });
    }
    await this.audit.record({ actorId: outcome.userId, action: 'user.signed_in', entityType: 'session', entityId: sessionId, ip });
    return { created: outcome.kind === 'created' };
  }

  @Public()
  @Post('password/sign-in')
  @HttpCode(200)
  async passwordSignIn(
    @Body({ schema: passwordSignInSchema }) body: z.output<typeof passwordSignInSchema>,
    @Req() req: RadarRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PasswordSignInResult> {
    const ip = clientIp(req);
    const user = await this.passwords.authenticate(body.mobile, body.password, ip).catch(async (err: unknown) => {
      if (err instanceof UnauthorizedException) {
        await this.audit.record({ action: 'auth.sign_in_failed', data: { mobile: body.mobile, method: 'password' }, ip });
      }
      throw err;
    });
    if (body.proof) {
      if (!user.requiresMfa || body.code || !(await this.passwords.consumeMfaProof(body.mobile, user.hash, body.proof))) throw new UnauthorizedException('تأیید شماره منقضی شده است؛ دوباره وارد شوید.');
    } else if (user.requiresMfa) {
      if (!body.code) {
        const challenge = await this.otp.request(body.mobile, ip, 'password_mfa');
        return { ok: false, requiresOtp: true, ...challenge };
      }
      if (!(await this.otp.verify(body.mobile, body.code, 'password_mfa'))) {
        throw new UnauthorizedException('کد وارد‌شده درست نیست.');
      }
    }
    const sessionId = await this.startSession(user.id, req, res, user.requiresMfa ? 'mfa' : 'password', user.hash);
    await this.audit.record({ actorId: user.id, action: 'user.signed_in', entityType: 'session', entityId: sessionId, ip });
    return { ok: true };
  }

  @Public()
  @Post('demo/sign-in')
  @HttpCode(200)
  async demoSignIn(
    @Body({ schema: demoLoginSchema }) body: z.output<typeof demoLoginSchema>,
    @Req() req: RadarRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ ok: true }> {
    const ip = clientIp(req);
    const user = await this.passwords.authenticateDemo(body.username, body.password, ip).catch(async (err: unknown) => {
      if (err instanceof UnauthorizedException) {
        await this.audit.record({ action: 'auth.sign_in_failed', data: { username: body.username, method: 'demo_password' }, ip });
      }
      throw err;
    });
    const sessionId = await this.startSession(user.id, req, res, 'demo_password', user.hash);
    await this.audit.record({ actorId: user.id, action: 'user.signed_in', entityType: 'session', entityId: sessionId, data: { method: 'demo_password' }, ip });
    return { ok: true };
  }

  @Get('password/status')
  passwordStatus(@CurrentUser() user: SessionUser) {
    return this.passwords.status(user.id, user.sessionId);
  }

  @Post('password/admin-mfa')
  @HttpCode(200)
  async changeAdminMfa(
    @CurrentUser() user: SessionUser,
    @Body({ schema: adminMfaSchema }) body: z.output<typeof adminMfaSchema>,
    @Req() req: RadarRequest,
  ) {
    const ip = clientIp(req);
    const result = await this.passwords.changeAdminMfa(user.id, user.sessionId, body, ip);
    if (result.ok) {
      await this.audit.record({ actorId: user.id, action: 'auth.admin_mfa_changed', ip, data: { enabled: body.enabled } });
    }
    return result;
  }

  @Post('password/setup-code')
  @HttpCode(200)
  requestSetupCode(@CurrentUser() user: SessionUser, @Req() req: RadarRequest) {
    return this.passwords.requestSetupCode(user.id, user.sessionId, clientIp(req));
  }

  @Post('password/setup-verify')
  @HttpCode(200)
  verifySetupCode(@CurrentUser() user: SessionUser, @Body({ schema: verifySetupCodeSchema }) body: z.output<typeof verifySetupCodeSchema>, @Req() req: RadarRequest) {
    return this.passwords.verifySetupCode(user.id, user.sessionId, body.code, clientIp(req));
  }

  @Public()
  @Post('password/reset-verify')
  @HttpCode(200)
  verifyResetCode(@Body({ schema: verifyOtpSchema }) body: z.output<typeof verifyOtpSchema>, @Req() req: RadarRequest) {
    return this.passwords.verifyResetCode(body.mobile, body.code, clientIp(req));
  }

  @Post('password/set')
  @HttpCode(200)
  async setPassword(
    @CurrentUser() user: SessionUser,
    @Body({ schema: setPasswordSchema }) body: z.output<typeof setPasswordSchema>,
    @Req() req: RadarRequest,
  ): Promise<{ ok: true }> {
    await this.passwords.set(user.id, user.sessionId, body, clientIp(req));
    await this.audit.record({ actorId: user.id, action: 'auth.password_set', ip: clientIp(req) });
    return { ok: true };
  }

  @Public()
  @Post('password/reset')
  @HttpCode(200)
  async resetPassword(
    @Body({ schema: resetPasswordSchema }) body: z.output<typeof resetPasswordSchema>,
    @Req() req: RadarRequest,
  ): Promise<{ ok: true }> {
    const userId = await this.passwords.reset(body.mobile, body.code, body.password, clientIp(req), body.proof);
    await this.audit.record({ actorId: userId, action: 'auth.password_reset', ip: clientIp(req) });
    return { ok: true };
  }

  @Post('logout')
  @HttpCode(200)
  async logout(@CurrentUser() user: SessionUser, @Res({ passthrough: true }) res: Response): Promise<{ ok: true }> {
    await this.sessions.revoke(user.sessionId);
    res.clearCookie(SESSION_COOKIE, { ...this.sessions.cookieOptions(), maxAge: undefined });
    await this.audit.record({ actorId: user.id, action: 'user.signed_out', entityType: 'session', entityId: user.sessionId });
    return { ok: true };
  }
}

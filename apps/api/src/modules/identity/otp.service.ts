import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { HttpException, HttpStatus, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { OTP_LENGTH, type InternalOtpPurpose, type RequestOtpResult } from '@radar/contracts';
import { APP_CONFIG, type AppConfig } from '../../core/config.js';
import { PrismaService } from '../../core/prisma.service.js';
import { SmsSender } from './sms.adapter.js';

export const OTP_TTL_SECONDS = 120;
export const OTP_MAX_ATTEMPTS = 5;

function hashCode(challengeId: string, code: string): string {
  return createHash('sha256').update(`${challengeId}:${code}`).digest('hex');
}

@Injectable()
export class OtpService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sms: SmsSender,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * Issues a code. The response is identical whether or not the number belongs to a user,
   * so the endpoint cannot be used to discover who is registered.
   * `sign_in` texts only existing active accounts; `register` also texts numbers with no account.
   * Disabled accounts never receive a code.
   */
  async request(mobile: string, ip: string | null, purpose: InternalOtpPurpose = 'sign_in'): Promise<RequestOtpResult> {
    const db = this.prisma.client;
    const now = Date.now();
    const recent = await db.otpChallenge.findMany({
      where: { purpose: { notIn: ['password_setup_grant', 'password_reset_grant', 'password_mfa_grant'] }, mobile, createdAt: { gte: new Date(now - 3600_000) } },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    const last = recent[0];
    if (last) {
      const wait = this.config.otpResendSeconds - Math.floor((now - last.createdAt.getTime()) / 1000);
      if (wait > 0) throw new HttpException({ message: `لطفاً ${wait} ثانیه‌ی دیگر دوباره تلاش کنید.`, retryAfter: wait }, HttpStatus.TOO_MANY_REQUESTS);
    }
    if (recent.length >= this.config.otpMaxPerHour) {
      throw new HttpException('تعداد درخواست کد بیش از حد مجاز است. یک ساعت دیگر تلاش کنید.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (ip) {
      const fromIp = await db.otpChallenge.count({ where: { purpose: { notIn: ['password_setup_grant', 'password_reset_grant', 'password_mfa_grant'] }, ip, createdAt: { gte: new Date(now - 3600_000) } } });
      if (fromIp >= this.config.otpMaxPerIpHour) {
        throw new HttpException('تعداد درخواست کد بیش از حد مجاز است. یک ساعت دیگر تلاش کنید.', HttpStatus.TOO_MANY_REQUESTS);
      }
    }

    const code = this.config.otpFixedCode ?? String(randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, '0');
    const challenge = await db.otpChallenge.create({
      data: { mobile, purpose, codeHash: 'pending', expiresAt: new Date(now + OTP_TTL_SECONDS * 1000), ip },
    });
    await db.otpChallenge.update({ where: { id: challenge.id }, data: { codeHash: hashCode(challenge.id, code) } });

    const user = await db.user.findUnique({ where: { mobile }, select: { status: true } });
    const send = user ? user.status === 'active' : purpose === 'register';
    if (send) await this.sms.sendOtp(mobile, code);

    return { resendAfter: this.config.otpResendSeconds, expiresIn: OTP_TTL_SECONDS };
  }

  /** A successful OTP can be exchanged for a short-lived, single-use, purpose-bound proof.
   * Only its hash is stored; no schema change or login session is needed for recovery. */
  async issuePasswordProof(mobile: string, purpose: 'password_setup_grant' | 'password_reset_grant' | 'password_mfa_grant', binding: string): Promise<string> {
    const proof = randomBytes(32).toString('hex');
    const codeHash = createHash('sha256').update(JSON.stringify([purpose, mobile, binding, proof])).digest('hex');
    await this.prisma.client.otpChallenge.create({
      data: { mobile, purpose, codeHash, expiresAt: new Date(Date.now() + 5 * 60_000) },
    });
    return proof;
  }

  async consumePasswordProof(mobile: string, purpose: 'password_setup_grant' | 'password_reset_grant' | 'password_mfa_grant', binding: string, proof: string): Promise<boolean> {
    const codeHash = createHash('sha256').update(JSON.stringify([purpose, mobile, binding, proof])).digest('hex');
    const updated = await this.prisma.client.otpChallenge.updateMany({
      where: { mobile, purpose, codeHash, consumedAt: null, expiresAt: { gt: new Date() } },
      data: { consumedAt: new Date() },
    });
    return updated.count === 1;
  }

  /** Verifies and consumes the latest live code for this number. Returns true on success. */
  async verify(mobile: string, code: string, purpose: InternalOtpPurpose = 'sign_in'): Promise<boolean> {
    const db = this.prisma.client;
    const challenge = await db.otpChallenge.findFirst({
      where: { mobile, purpose },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge || challenge.consumedAt || challenge.expiresAt <= new Date()) throw new UnauthorizedException('کد منقضی شده است. کد جدید بگیرید.');
    if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
      throw new UnauthorizedException('تعداد تلاش‌ها بیش از حد مجاز است. کد جدید بگیرید.');
    }
    const expected = Buffer.from(challenge.codeHash, 'hex');
    const actual = Buffer.from(hashCode(challenge.id, code), 'hex');
    const ok = expected.length === actual.length && timingSafeEqual(expected, actual);
    const updated = await db.otpChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: OTP_MAX_ATTEMPTS } },
      data: ok ? { consumedAt: new Date() } : { attempts: { increment: 1 } },
    });
    return ok && updated.count === 1;
  }
}

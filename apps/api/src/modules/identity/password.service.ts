import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { ConflictException, HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import type { AdminMfaResult, InternalOtpPurpose, PasswordStatus } from '@radar/contracts';
import { isDemoLoginId, PRIVILEGED_ROLES } from '@radar/contracts';
import { Prisma } from '@radar/db';
import { PrismaService } from '../../core/prisma.service.js';
import { AccessService } from '../access/access.service.js';
import { OtpService } from './otp.service.js';

const WINDOW_MS = 15 * 60_000;
const ENROLL_MS = 10 * 60_000;
const MAX_ACCOUNT = 10;
const MAX_IP = 60;
const BAD = 'اطلاعات ورود معتبر نیست.';
const RECOVERY_BAD = 'بازیابی رمز انجام نشد. کد و شماره را بررسی کنید؛ مدیران با پشتیبانی تماس بگیرند.';
// OWASP scrypt minimum alternative N=2^15, r=8, p=3. Limit concurrent KDF memory on small instances.
const SCRYPT = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const DUMMY_SALT = Buffer.alloc(16, 0x42);
let hashing = 0;

async function derive(password: string, salt: Buffer): Promise<Buffer> {
  if (hashing >= 2) throw new HttpException('درخواست زیاد است؛ کمی بعد تلاش کنید.', HttpStatus.TOO_MANY_REQUESTS);
  hashing++;
  try {
    return await new Promise<Buffer>((resolve, reject) => {
      scrypt(password, salt, 64, SCRYPT, (err, key) => err ? reject(err) : resolve(key));
    });
  } finally { hashing--; }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return ['scrypt-v1', salt.toString('hex'), key.toString('hex')].join('$');
}

/** Unknown users and users without passwords perform the same KDF as a real account. */
export async function verifyPassword(password: string, encoded: string | null): Promise<boolean> {
  const [version, saltHex, hashHex] = (encoded ?? '').split('$');
  const valid = version === 'scrypt-v1' && /^[0-9a-f]{32}$/.test(saltHex ?? '') && /^[0-9a-f]{128}$/.test(hashHex ?? '');
  const key = await derive(password, valid ? Buffer.from(saltHex!, 'hex') : DUMMY_SALT);
  return valid && timingSafeEqual(key, Buffer.from(hashHex!, 'hex'));
}

@Injectable()
export class PasswordService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly otp: OtpService,
  ) {}

  /** Persistent, independent per-account and per-IP windows (including unknown accounts). */
  async limit(mobile: string, ip: string | null) {
    const db = this.prisma.client;
    const window = Math.floor(Date.now() / WINDOW_MS);
    const expiresAt = new Date((window + 1) * WINDOW_MS);
    const bucket = async (kind: string, value: string, max: number) => {
      const key = createHash('sha256').update(`${window}:${kind}:${value}`).digest('hex');
      const rows = await db.$queryRaw<{ attempts: number }[]>`
        INSERT INTO password_rate_buckets (key, "expiresAt", attempts) VALUES (${key}, ${expiresAt}, 1)
        ON CONFLICT (key) DO UPDATE SET attempts = password_rate_buckets.attempts + 1
        RETURNING attempts`;
      if ((rows[0]?.attempts ?? max + 1) > max) throw new HttpException('تعداد تلاش‌ها بیش از حد مجاز است. کمی بعد دوباره تلاش کنید.', 429);
    };
    // IP first so one client cannot fill the table with arbitrarily many account keys.
    await bucket('ip', ip ?? 'unknown', MAX_IP);
    await bucket('account', mobile, MAX_ACCOUNT);
    await db.passwordRateBucket.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  }

  async authenticate(mobile: string, password: string, ip: string | null) {
    await this.limit(mobile, ip);
    const user = await this.prisma.client.user.findUnique({
      where: { mobile }, select: { id: true, status: true, password: { select: { hash: true } } },
    });
    const hash = user?.status === 'active' ? user.password?.hash ?? null : null;
    if (!(await verifyPassword(password, hash)) || !user || !hash) throw new UnauthorizedException(BAD);
    return { id: user.id, hash, requiresMfa: await this.access.requiresMfa(user.id) };
  }

  async authenticateDemo(username: string, password: string, ip: string | null) {
    if (!isDemoLoginId(username)) throw new UnauthorizedException(BAD);
    const user = await this.authenticate(username, password, ip);
    // An administrator is never allowed to use the password-only demo route, even with MFA opt-out.
    if (user.requiresMfa || await this.access.isAdministrator(user.id)) throw new UnauthorizedException(BAD);
    return user;
  }

  async requiresPasswordMfa(userId: string): Promise<boolean> {
    if (!(await this.access.requiresMfa(userId))) return false;
    return !!(await this.prisma.client.passwordCredential.findUnique({ where: { userId }, select: { userId: true } }));
  }

  async issueMfaProof(userId: string, mobile: string): Promise<string> {
    const credential = await this.prisma.client.passwordCredential.findUnique({ where: { userId }, select: { hash: true } });
    if (!credential) throw new UnauthorizedException(BAD);
    return this.otp.issuePasswordProof(mobile, 'password_mfa_grant', credential.hash);
  }

  async consumeMfaProof(mobile: string, hash: string, proof: string): Promise<boolean> {
    return this.otp.consumePasswordProof(mobile, 'password_mfa_grant', hash, proof);
  }

  private async state(userId: string, sessionId: string) {
    const db = this.prisma.client;
    const [user, session, requiresMfa] = await Promise.all([
      db.user.findUnique({ where: { id: userId }, select: { mobile: true, status: true, password: { select: { hash: true } } } }),
      db.session.findUnique({ where: { id: sessionId }, select: { userId: true, authMethod: true, createdAt: true, revokedAt: true, expiresAt: true } }),
      this.access.requiresMfa(userId),
    ]);
    if (!user || user.status !== 'active' || !session || session.userId !== userId || session.revokedAt || session.expiresAt <= new Date()) {
      throw new UnauthorizedException(BAD);
    }
    const recentOtp = session.authMethod === 'otp' && Date.now() - session.createdAt.getTime() < ENROLL_MS;
    return { user, session, requiresMfa, recentOtp };
  }

  async status(userId: string, sessionId: string): Promise<PasswordStatus> {
    const { user, requiresMfa, recentOtp } = await this.state(userId, sessionId);
    return { hasPassword: !!user.password, requiresMfa, canEnroll: recentOtp };
  }

  /** No target ID from the caller. Require both factors again, even for an MFA session. */
  async changeAdminMfa(userId: string, sessionId: string, input: { enabled: boolean; currentPassword: string; code?: string }, ip: string | null): Promise<AdminMfaResult> {
    const { user, session, requiresMfa } = await this.state(userId, sessionId);
    if (!user.password || !(await this.access.isAdministrator(userId)) || (requiresMfa && session.authMethod !== 'mfa')) {
      throw new UnauthorizedException(BAD);
    }
    if (requiresMfa === input.enabled) throw new ConflictException('وضعیت ورود تغییر کرده است. صفحه را تازه کنید.');
    await this.limit(user.mobile, ip);
    const hash = user.password.hash;
    if (!(await verifyPassword(input.currentPassword, hash))) throw new UnauthorizedException(BAD);

    // A login code, a code from another session, or one for the opposite action cannot be used here.
    const purpose: InternalOtpPurpose = `admin_mfa_${input.enabled ? 'enable' : 'disable'}:${sessionId}`;
    if (!input.code) return { ok: false, ...(await this.otp.request(user.mobile, ip, purpose)) };
    if (!(await this.otp.verify(user.mobile, input.code, purpose))) throw new UnauthorizedException(BAD);

    await this.prisma.client.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: {
          id: userId, status: 'active', adminMfaEnabled: !input.enabled,
          roles: { some: { role: { in: [...PRIVILEGED_ROLES] } } },
          password: { is: { hash } },
        },
        data: { adminMfaEnabled: input.enabled },
      });
      if (updated.count !== 1) throw new ConflictException('اطلاعات حساب تغییر کرده است. دوباره وارد شوید.');
      const valid = await tx.session.updateMany({
        where: { id: sessionId, userId, revokedAt: null, expiresAt: { gt: new Date() } },
        data: { authMethod: 'mfa' },
      });
      if (valid.count !== 1) throw new UnauthorizedException(BAD);
      await tx.session.updateMany({ where: { userId, id: { not: sessionId }, revokedAt: null }, data: { revokedAt: new Date() } });
    });
    return { ok: true };
  }

  async requestSetupCode(userId: string, sessionId: string, ip: string | null) {
    const { user } = await this.state(userId, sessionId);
    if (user.password) throw new ConflictException('برای تغییر رمز، رمز فعلی را وارد کنید.');
    return this.otp.request(user.mobile, ip, 'password_setup');
  }

  async verifySetupCode(userId: string, sessionId: string, code: string, ip: string | null) {
    const { user } = await this.state(userId, sessionId);
    await this.limit(user.mobile, ip);
    if (user.password || !(await this.otp.verify(user.mobile, code, 'password_setup'))) throw new UnauthorizedException(BAD);
    return { proof: await this.otp.issuePasswordProof(user.mobile, 'password_setup_grant', sessionId) };
  }

  async verifyResetCode(mobile: string, code: string, ip: string | null) {
    await this.limit(mobile, ip);
    const user = await this.prisma.client.user.findUnique({ where: { mobile }, select: { id: true, status: true, password: { select: { hash: true } } } });
    if (!(await this.otp.verify(mobile, code, 'password_reset')) || !user || user.status !== 'active' || !user.password || await this.access.isAdministrator(user.id)) throw new UnauthorizedException(RECOVERY_BAD);
    return { proof: await this.otp.issuePasswordProof(mobile, 'password_reset_grant', user.password.hash) };
  }

  async set(userId: string, sessionId: string, input: { password: string; currentPassword?: string; code?: string; proof?: string }, ip: string | null) {
    const { user, requiresMfa, recentOtp, session } = await this.state(userId, sessionId);
    if (isDemoLoginId(user.mobile)) throw new UnauthorizedException('رمز حساب آزمایشی را مدیر ارشد از پنل کاربران تغییر می‌دهد.');
    await this.limit(user.mobile, ip);
    if (user.password) {
      if (requiresMfa && session.authMethod !== 'mfa') throw new UnauthorizedException(BAD);
      if (!input.currentPassword || !(await verifyPassword(input.currentPassword, user.password.hash))) throw new UnauthorizedException(BAD);
    } else if (!recentOtp && !(input.proof ? await this.otp.consumePasswordProof(user.mobile, 'password_setup_grant', sessionId, input.proof) : input.code && await this.otp.verify(user.mobile, input.code, 'password_setup'))) {
      throw new UnauthorizedException('برای تعیین رمز ابتدا شماره موبایل را دوباره تأیید کنید.');
    }
    const hash = await hashPassword(input.password);
    const db = this.prisma.client;
    try {
      await db.$transaction(async (tx) => {
        if (user.password) {
          const updated = await tx.passwordCredential.updateMany({ where: { userId, hash: user.password.hash }, data: { hash } });
          if (updated.count !== 1) throw new ConflictException('رمز تغییر کرده است؛ دوباره وارد شوید.');
        } else {
          await tx.passwordCredential.create({ data: { userId, hash } });
        }
        // Keep only the initiating active session; first enrolment proves the verified mobile.
        const valid = await tx.session.updateMany({
          where: { id: sessionId, userId, revokedAt: null, expiresAt: { gt: new Date() } },
          data: { authMethod: requiresMfa ? 'mfa' : session.authMethod },
        });
        if (valid.count !== 1) throw new UnauthorizedException(BAD);
        await tx.session.updateMany({ where: { userId, id: { not: sessionId }, revokedAt: null }, data: { revokedAt: new Date() } });
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('رمز قبلاً تعیین شده است؛ دوباره وارد شوید.');
      throw e;
    }
  }

  async reset(mobile: string, code: string | undefined, password: string, ip: string | null, proof?: string) {
    await this.limit(mobile, ip);
    // OTP-only recovery must not defeat the second factor of an administrator.
    const user = await this.prisma.client.user.findUnique({ where: { mobile }, select: { id: true, status: true, password: { select: { hash: true } } } });
    const legacyValid = !proof && code ? await this.otp.verify(mobile, code, 'password_reset') : false;
    if (!user || user.status !== 'active' || !user.password || await this.access.isAdministrator(user.id)) throw new UnauthorizedException(RECOVERY_BAD);
    const valid = proof ? await this.otp.consumePasswordProof(mobile, 'password_reset_grant', user.password.hash, proof) : legacyValid;
    if (!valid) throw new UnauthorizedException(RECOVERY_BAD);
    const hash = await hashPassword(password);
    await this.prisma.client.$transaction(async (tx) => {
      const updated = await tx.passwordCredential.updateMany({ where: { userId: user.id, hash: user.password!.hash }, data: { hash } });
      if (updated.count !== 1) throw new UnauthorizedException(RECOVERY_BAD);
      await tx.session.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
    });
    return user.id;
  }
}

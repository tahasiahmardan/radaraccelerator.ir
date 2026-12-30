import { isDemoLoginId } from '@radar/contracts';
import type { Prisma } from '@radar/db';
import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { CookieOptions } from 'express';
import { APP_CONFIG, type AppConfig } from '../../core/config.js';
import { AccessService } from '../access/access.service.js';
import { PrismaService } from '../../core/prisma.service.js';

export type SessionAuthMethod = 'otp' | 'password' | 'mfa' | 'demo_password';

export const SESSION_COOKIE = 'radar_session';
const TOUCH_INTERVAL_MS = 5 * 60_000;

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

/** Opaque, revocable sessions. Only a hash of the token is stored. */
@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.config.cookieSecure,
      path: '/',
      maxAge: this.config.sessionDays * 86_400_000,
    };
  }

  async create(userId: string, meta: { ip: string | null; userAgent: string | null }, authMethod: SessionAuthMethod = 'otp', expectedPasswordHash?: string) {
    const token = randomBytes(32).toString('base64url');
    const createSession = (tx: Prisma.TransactionClient) => tx.session.create({
      data: {
        userId,
        authMethod,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + (authMethod === 'demo_password' ? 8 * 3_600_000 : this.config.sessionDays * 86_400_000)),
        ip: meta.ip,
        userAgent: meta.userAgent?.slice(0, 300) ?? null,
      },
    });
    const session = expectedPasswordHash === undefined
      ? await createSession(this.prisma.client)
      : await this.prisma.client.$transaction(async (tx) => {
          const rows = await tx.$queryRaw<{ hash: string }[]>`SELECT hash FROM password_credentials WHERE "userId" = ${userId}::uuid FOR UPDATE`;
          if (rows[0]?.hash !== expectedPasswordHash) throw new UnauthorizedException('اطلاعات ورود معتبر نیست.');
          return createSession(tx);
        });
    return { token, sessionId: session.id };
  }

  async resolve(token: string): Promise<{ userId: string; sessionId: string } | null> {
    const db = this.prisma.client;
    const s = await db.session.findUnique({
      where: { tokenHash: sha256(token) },
      include: { user: { select: { status: true, mobile: true } } },
    });
    if (!s || s.revokedAt || s.expiresAt <= new Date() || s.user.status !== 'active') return null;
    if (s.authMethod === 'demo_password' || s.user.mobile.startsWith('demo-user-')) {
      if (s.authMethod !== 'demo_password' || !isDemoLoginId(s.user.mobile) || await this.access.isAdministrator(s.userId)) return null;
    }
    // A password-enabled admin cannot reuse a pre-enrolment or password-only session.
    // Check current roles, including users promoted after their original sign-in.
    if (s.authMethod !== 'mfa' && await db.passwordCredential.findUnique({ where: { userId: s.userId }, select: { userId: true } })) {
      if (await this.access.requiresMfa(s.userId)) return null;
    }
    if (Date.now() - s.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
      await db.session.update({ where: { id: s.id }, data: { lastSeenAt: new Date() } });
    }
    return { userId: s.userId, sessionId: s.id };
  }

  /** Ends every open session of a user (deactivation, archive). */
  async revokeAll(userId: string, tx: Prisma.TransactionClient = this.prisma.client): Promise<void> {
    await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  async revoke(sessionId: string): Promise<void> {
    await this.prisma.client.session.update({ where: { id: sessionId }, data: { revokedAt: new Date() } });
  }
}

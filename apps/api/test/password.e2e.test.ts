import 'reflect-metadata';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap.js';
import { PrismaService } from '../src/core/prisma.service.js';

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://radar:radar@localhost:5432/radar_test';
process.env.OTP_DEV_FIXED_CODE = '11111';
process.env.APP_ENV = 'test';
process.env.OTP_MAX_PER_IP_HOUR = '100000';
process.env.WEB_ORIGIN = 'http://localhost:3000';
process.env.BACKUP_DIR = mkdtempSync(path.join(tmpdir(), 'radar-backup-test-'));

let app: INestApplication;
let prisma: PrismaService;

beforeAll(async () => {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = configureApp(mod.createNestApplication());
  await app.init();
  prisma = app.get(PrismaService);
});
afterAll(async () => {
  await prisma?.client.user.deleteMany({ where: { mobile: { in: ['09000000881', '09000000882', '09000000884', '09000000885', '09000000886', '09000000887', '09000000888'] } } });
  await prisma?.client.otpChallenge.deleteMany({ where: { mobile: { in: ['09000000881', '09000000882', '09000000884', '09000000885', '09000000886', '09000000887', '09000000888'] } } });
  await prisma?.client.passwordRateBucket.deleteMany({});
  await app?.close();
  rmSync(process.env.BACKUP_DIR!, { recursive: true, force: true });
});

const http = () => request(app.getHttpServer());

async function clearOtp(mobile: string) {
  await prisma.client.otpChallenge.deleteMany({ where: { mobile } });
}

async function signIn(mobile: string): Promise<string> {
  await clearOtp(mobile);
  await http().post('/auth/otp/request').send({ mobile }).expect(200);
  const res = await http().post('/auth/otp/verify').send({ mobile, code: '11111' }).expect(200);
  const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('radar_session='));
  expect(cookie).toBeDefined();
  expect(cookie).toMatch(/HttpOnly/);
  return cookie!.split(';')[0]!;
}


describe('password authentication and recovery', () => {
  const password = 'Abcd1234';
  const replacement = 'a different test passphrase 82';
  const issue = async (mobile: string, purpose = 'sign_in') => {
    await clearOtp(mobile);
    await http().post('/auth/otp/request').send({ mobile, purpose }).expect(200);
  };
  const sessionCookie = (res: { headers: Record<string, unknown> }) =>
    ([] as string[]).concat((res.headers['set-cookie'] ?? []) as string[]).find((c) => c.startsWith('radar_session='))!.split(';')[0]!;
  const enroll = async (mobile: string, admin = false) => {
    const user = await prisma.client.user.create({ data: { mobile, fullName: 'آزمون رمز' } });
    if (admin) await prisma.client.roleAssignment.create({ data: { userId: user.id, role: 'super_admin', scopeType: 'platform' } });
    const cookie = await signIn(mobile);
    await http().get('/auth/password/status').set('Cookie', cookie).expect(200, { hasPassword: false, canEnroll: true, requiresMfa: admin });
    await http().post('/auth/password/set').set('Cookie', cookie).send({ password }).expect(200);
    const credential = await prisma.client.passwordCredential.findUniqueOrThrow({ where: { userId: user.id } });
    expect(credential.hash).not.toContain(password);
    expect(credential.hash).toMatch(/^scrypt-v1\$/);
    return { user, cookie };
  };

  it('sets a password after OTP, signs in independently, changes and resets it, revoking old sessions', async () => {
    const mobile = '09000000881';
    const { cookie } = await enroll(mobile);
    await http().post('/auth/password/sign-in').send({ mobile, password: 'incorrect' }).expect(401);
    const login = await http().post('/auth/password/sign-in').send({ mobile, password }).expect(200, { ok: true });
    const logged = sessionCookie(login);
    await http().get('/me').set('Cookie', logged).expect(200);
    await http().post('/auth/password/set').set('Cookie', logged).send({ password: replacement, currentPassword: 'wrong' }).expect(401);
    await http().post('/auth/password/set').set('Cookie', logged).send({ password: replacement, currentPassword: password }).expect(200);
    await http().get('/me').set('Cookie', cookie).expect(401);
    await http().post('/auth/password/sign-in').send({ mobile, password }).expect(401);
    await issue(mobile);
    // A sign-in code cannot be used to reset a password.
    await http().post('/auth/password/reset').send({ mobile, code: '11111', password }).expect(401);
    await issue(mobile, 'password_reset');
    const verified = await http().post('/auth/password/reset-verify').send({ mobile, code: '11111' }).expect(200);
    expect(verified.body.proof).toMatch(/^[a-f0-9]{64}$/);
    expect(verified.headers['set-cookie']).toBeUndefined();
    await http().post('/auth/password/reset').send({ mobile, proof: verified.body.proof, password }).expect(200);
    await http().get('/me').set('Cookie', logged).expect(401);
    await http().post('/auth/password/sign-in').send({ mobile, password }).expect(200, { ok: true });
  });

  it('requires both factors for an enrolled administrator and rejects OTP-only entry and recovery', async () => {
    const mobile = '09000000882';
    await enroll(mobile, true);
    await issue(mobile);
    const otpFirst = await http().post('/auth/otp/verify').send({ mobile, code: '11111' }).expect(200);
    expect(otpFirst.body.requiresPassword).toBe(true);
    expect(otpFirst.headers['set-cookie']).toBeUndefined();
    await http().post('/auth/password/sign-in').send({ mobile, password: 'incorrect', proof: otpFirst.body.proof }).expect(401);
    const otpFirstDone = await http().post('/auth/password/sign-in').send({ mobile, password, proof: otpFirst.body.proof }).expect(200);
    await http().get('/me').set('Cookie', sessionCookie(otpFirstDone)).expect(200);
    await http().post('/auth/password/sign-in').send({ mobile, password, proof: otpFirst.body.proof }).expect(401);
    await issue(mobile, 'register');
    await http().post('/auth/register').send({ mobile, code: '11111', fullName: 'آزمون مدیر', companyName: 'آزمون' }).expect(401);
    await issue(mobile, 'password_reset');
    await http().post('/auth/password/reset').send({ mobile, code: '11111', password: replacement }).expect(401);
    await clearOtp(mobile);
    const first = await http().post('/auth/password/sign-in').send({ mobile, password }).expect(200);
    expect(first.body.requiresOtp).toBe(true);
    expect(first.headers['set-cookie']).toBeUndefined();
    await http().post('/auth/password/sign-in').send({ mobile, password, code: '22222' }).expect(401);
    const done = await http().post('/auth/password/sign-in').send({ mobile, password, code: '11111' }).expect(200);
    await http().get('/me').set('Cookie', sessionCookie(done)).expect(200);
    await http().post('/auth/password/sign-in').send({ mobile, password, code: '11111' }).expect(401);
  });

  it('lets only the signed-in admin change MFA with fresh, purpose-bound proof of both factors', async () => {
    const mobile = '09000000885';
    const { cookie } = await enroll(mobile, true);
    const change = (enabled: boolean, code?: string, currentPassword = password) =>
      http().post('/auth/password/admin-mfa').set('Cookie', cookie).send({ enabled, currentPassword, code });
    await issue(mobile);
    await change(false, '11111').expect(401); // not the sign-in code
    await clearOtp(mobile);
    await change(false, undefined, 'wrong').expect(401);
    const challenge = await change(false).expect(200);
    expect(challenge.body.ok).toBe(false);
    await change(false, '99999').expect(401);
    await change(false, '11111').expect(200, { ok: true });
    const login = await http().post('/auth/password/sign-in').send({ mobile, password }).expect(200, { ok: true });
    await issue(mobile, 'password_reset');
    await http().post('/auth/password/reset-verify').send({ mobile, code: '11111' }).expect(401);
    await clearOtp(mobile);
    await change(true).expect(200);
    await change(true, '11111').expect(200, { ok: true });
    await http().get('/me').set('Cookie', sessionCookie(login)).expect(401);
    await http().get('/me').set('Cookie', cookie).expect(200);
    await clearOtp(mobile);
    await issue(mobile);
    const challengeAgain = await http().post('/auth/otp/verify').send({ mobile, code: '11111' }).expect(200);
    expect(challengeAgain.body.requiresPassword).toBe(true);
    expect(challengeAgain.headers['set-cookie']).toBeUndefined();
  }, 20_000);

  it('does not let a non-admin change MFA or target another account', async () => {
    const mobile = '09000000886';
    const { cookie } = await enroll(mobile);
    const post = () => http().post('/auth/password/admin-mfa').set('Cookie', cookie);
    await post().send({ enabled: true, currentPassword: password }).expect(401);
    await post().send({ userId: 'other', enabled: false, currentPassword: password }).expect(400);
  });

  it('honours the initial choice made when creating an admin', async () => {
    const mobile = '09000000887';
    const owner = await enroll('09000000888', true);
    const created = await http().post('/admin/users').set('Cookie', owner.cookie).send({
      mobile, fullName: 'مدیر آزمایشی', roles: ['admin'], adminMfaEnabled: false,
    }).expect(201);
    expect(created.body.roles).toContain('admin');
    const cookie = await signIn(mobile);
    const status = await http().get('/auth/password/status').set('Cookie', cookie).expect(200);
    expect(status.body.requiresMfa).toBe(false);
    await http().post('/auth/password/set').set('Cookie', cookie).send({ password }).expect(200);
    await http().post('/auth/password/sign-in').send({ mobile, password }).expect(200, { ok: true });
    await http().put(`/admin/users/${created.body.id}/roles`).set('Cookie', owner.cookie).send({ roles: ['coach'] }).expect(200);
    await http().put(`/admin/users/${created.body.id}/roles`).set('Cookie', owner.cookie).send({ roles: ['admin'] }).expect(200);
    await http().get('/me').set('Cookie', cookie).expect(401);
    await clearOtp(mobile); // isolate the new challenge from the initial sign-in cooldown
    const restored = await http().post('/auth/password/sign-in').send({ mobile, password }).expect(200);
    expect(restored.body.requiresOtp).toBe(true);
  });

  it('verifies an old session setup code before showing a password form; proof is session-bound', async () => {
    const mobile = '09000000884';
    const user = await prisma.client.user.create({ data: { mobile, fullName: 'آزمون تنظیم رمز' } });
    const first = await signIn(mobile);
    const second = await signIn(mobile);
    await prisma.client.session.updateMany({ where: { userId: user.id }, data: { createdAt: new Date(Date.now() - 11 * 60_000) } });
    await clearOtp(mobile);
    await http().post('/auth/password/setup-code').set('Cookie', first).expect(200);
    await http().post('/auth/password/setup-verify').set('Cookie', first).send({ code: '22222' }).expect(401);
    const verified = await http().post('/auth/password/setup-verify').set('Cookie', first).send({ code: '11111' }).expect(200);
    await http().post('/auth/password/set').set('Cookie', second).send({ password, proof: verified.body.proof }).expect(401);
    await http().post('/auth/password/set').set('Cookie', first).send({ password, proof: verified.body.proof }).expect(200);
    await http().post('/auth/password/set').set('Cookie', first).send({ password: replacement, proof: verified.body.proof }).expect(401);
  });

  it('limits repeated password guesses and never exposes whether an unknown mobile exists', async () => {
    const mobile = '09000000883';
    const known = await http().post('/auth/password/sign-in').send({ mobile: '09000000001', password }).expect(401);
    for (let i = 0; i < 10; i++) {
      const unknown = await http().post('/auth/password/sign-in').send({ mobile, password }).expect(401);
      expect(unknown.body.message).toEqual(known.body.message);
    }
    await http().post('/auth/password/sign-in').send({ mobile, password }).expect(429);
    await http().post('/auth/password/set').send({ password }).expect(401);
  });
});

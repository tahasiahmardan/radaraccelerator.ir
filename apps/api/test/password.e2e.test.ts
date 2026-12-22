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
  await prisma?.client.user.deleteMany({ where: { mobile: { in: ['09000000881', '09000000882'] } } });
  await prisma?.client.otpChallenge.deleteMany({ where: { mobile: { in: ['09000000881', '09000000882'] } } });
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
  const password = 'integration test passphrase 93';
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
    await http().post('/auth/password/reset').send({ mobile, code: '11111', password }).expect(200);
    await http().get('/me').set('Cookie', logged).expect(401);
    await http().post('/auth/password/sign-in').send({ mobile, password }).expect(200, { ok: true });
  });

  it('requires both factors for an enrolled administrator and rejects OTP-only entry and recovery', async () => {
    const mobile = '09000000882';
    await enroll(mobile, true);
    await issue(mobile);
    await http().post('/auth/otp/verify').send({ mobile, code: '11111' }).expect(401);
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

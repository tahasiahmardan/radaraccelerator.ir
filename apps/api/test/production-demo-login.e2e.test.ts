import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap.js';
import { PrismaService } from '../src/core/prisma.service.js';

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://radar:radar@localhost:5432/radar_test';
process.env.APP_ENV = 'test';
process.env.OTP_DEV_FIXED_CODE = '11111';
// Like the other integration suites, isolate this test from the shared runner IP's OTP quota.
// This is test-only; the Production limits remain unchanged.
process.env.OTP_MAX_PER_IP_HOUR = '100000';

let app: INestApplication;
let prisma: PrismaService;
beforeAll(async () => {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = configureApp(mod.createNestApplication());
  await app.init();
  prisma = app.get(PrismaService);
});
afterAll(async () => app?.close());

const http = () => request(app.getHttpServer());
async function signIn(mobile: string) {
  await prisma.client.otpChallenge.deleteMany({ where: { mobile } });
  await http().post('/auth/otp/request').send({ mobile }).expect(200);
  const response = await http().post('/auth/otp/verify').send({ mobile, code: '11111' }).expect(200);
  return ([] as string[]).concat(response.headers['set-cookie'] ?? []).find(c => c.startsWith('radar_session='))!.split(';')[0]!;
}

it('only a real super admin can provision a non-admin demo password; login and revocation work without OTP', async () => {
  const admin = await signIn('09000000021');
  const manager = await signIn('09000000023');
  const username = 'demo-user-03';
  const user = await prisma.client.user.create({ data: { fullName: 'کاربر نمایشی', mobile: username, status: 'inactive' } });
  const privileged = await prisma.client.user.create({ data: { fullName: 'مدیر نمایشی', mobile: 'demo-user-11', status: 'inactive' } });
  const company = await prisma.client.company.create({ data: { name: 'شرکت تست ورود' } });
  try {
    await prisma.client.roleAssignment.create({ data: { userId: user.id, role: 'company_member' } });
    await prisma.client.roleAssignment.create({ data: { userId: privileged.id, role: 'admin' } });
    await prisma.client.companyMember.create({ data: { userId: user.id, companyId: company.id, memberRole: 'owner' } });
    const password = randomBytes(6).toString('base64url'); // exactly eight characters
    const endpoint = `/admin/users/${user.id}/demo-password`;
    await http().post('/auth/demo/sign-in').send({ username, password }).expect(401);
    await http().post('/auth/otp/request').send({ mobile: username }).expect(400);
    await http().post('/auth/password/sign-in').send({ mobile: username, password }).expect(400);
    await http().put(`/admin/users/${user.id}/status`).set('Cookie', admin).send({ status: 'active' }).expect(400);
    await http().put(endpoint).set('Cookie', manager).send({ password }).expect(403);
    await http().put(`/admin/users/${privileged.id}/demo-password`).set('Cookie', admin).send({ password }).expect(400);
    await http().put(endpoint).set('Cookie', admin).send({ password: 'Abcd123' }).expect(400);
    await http().put(endpoint).set('Cookie', admin).send({ password: '11111111' }).expect(400);
    const activated = await http().put(endpoint).set('Cookie', admin).send({ password }).expect(200);
    expect(activated.body).toEqual({ ok: true });
    const stored = await prisma.client.passwordCredential.findUniqueOrThrow({ where: { userId: user.id } });
    expect(stored.hash).not.toContain(password);
    await http().post('/auth/demo/sign-in').send({ username, password: 'incorrect' }).expect(401);
    const response = await http().post('/auth/demo/sign-in').send({ username, password }).expect(200);
    expect(response.body).toEqual({ ok: true });
    const cookie = ([] as string[]).concat(response.headers['set-cookie'] ?? []).find(c => c.startsWith('radar_session='))!.split(';')[0]!;
    const me = await http().get('/me').set('Cookie', cookie).expect(200);
    expect(me.body.id).toBe(user.id);
    expect(me.body.roles).toEqual(['company_member']);
    await http().get('/admin/users').set('Cookie', cookie).expect(403);
    await http().put(`/admin/users/${user.id}/roles`).set('Cookie', admin).send({ roles: ['super_admin'] }).expect(400);
    const replacement = randomBytes(18).toString('base64url');
    await http().put(endpoint).set('Cookie', admin).send({ password: replacement }).expect(200);
    await http().get('/me').set('Cookie', cookie).expect(401);
    await http().post('/auth/demo/sign-in').send({ username, password }).expect(401);
    const signedAgain = await http().post('/auth/demo/sign-in').send({ username, password: replacement }).expect(200);
    const secondCookie = ([] as string[]).concat(signedAgain.headers['set-cookie'] ?? []).find(c => c.startsWith('radar_session='))!.split(';')[0]!;
    await http().put(`/admin/users/${user.id}/status`).set('Cookie', admin).send({ status: 'inactive' }).expect(200);
    await http().get('/me').set('Cookie', secondCookie).expect(401);
    await http().post('/auth/demo/sign-in').send({ username, password: replacement }).expect(401);
    await http().post('/auth/demo/sign-in').send({ username: 'demo-user-21', password }).expect(400);
  } finally {
    await prisma.client.user.deleteMany({ where: { id: { in: [user.id, privileged.id] } } });
    await prisma.client.company.delete({ where: { id: company.id } });
  }
});

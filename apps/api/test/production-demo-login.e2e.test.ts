import 'reflect-metadata';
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

let app: INestApplication;
let prisma: PrismaService;
beforeAll(async () => {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = configureApp(mod.createNestApplication());
  await app.init();
  prisma = app.get(PrismaService);
});
afterAll(async () => app?.close());

it('rejects activation or OTP login for a non-dialable demo account', async () => {
  const http = () => request(app.getHttpServer());
  const superMobile = '09000000021';
  await prisma.client.otpChallenge.deleteMany({ where: { mobile: superMobile } });
  await http().post('/auth/otp/request').send({ mobile: superMobile }).expect(200);
  const signIn = await http().post('/auth/otp/verify').send({ mobile: superMobile, code: '11111' }).expect(200);
  const cookie = ([] as string[]).concat(signIn.headers['set-cookie'] ?? []).find(c => c.startsWith('radar_session='))!.split(';')[0]!;
  const mobile = 'demo-user-integration';
  const user = await prisma.client.user.create({ data: { fullName: 'کاربر نمایشی', mobile, status: 'inactive' } });
  try {
    await http().put(`/admin/users/${user.id}/status`).set('Cookie', cookie).send({ status: 'active' }).expect(400);
    await http().post('/auth/otp/request').send({ mobile }).expect(400);
    expect((await prisma.client.user.findUniqueOrThrow({ where: { id: user.id } })).status).toBe('inactive');
  } finally {
    await prisma.client.user.delete({ where: { id: user.id } });
  }
});

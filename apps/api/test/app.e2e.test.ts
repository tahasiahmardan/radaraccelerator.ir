import 'reflect-metadata';
import { createHash, randomBytes } from 'node:crypto';
import { APP_CONFIG, type AppConfig } from '../src/core/config.js';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap.js';
import { tehranYmd, zonedInstant } from '@radar/contracts';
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
afterAll(async () => app?.close());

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

describe('health & branding', () => {
  it('is healthy', () => http().get('/health').expect(200, { status: 'ok' }));
  it('serves brand tokens publicly', async () => {
    const res = await http().get('/branding').expect(200);
    expect(res.body.primary).toBe('#35BDD1');
    expect(res.body.primaryText).toBe('#000000');
  });
});

describe('sign-in with mobile + OTP', () => {
  it('requires a session for private routes', () => http().get('/me').expect(401));

  it('rejects an invalid mobile with a Persian field message', async () => {
    const res = await http().post('/auth/otp/request').send({ mobile: '12' }).expect(400);
    expect(res.body.fields.mobile).toContain('موبایل');
  });

  it('signs in with Persian digits and returns the user', async () => {
    const mobile = '۰۹۰۰۰۰۰۰۰۰۲';
    await clearOtp('09000000002');
    await http().post('/auth/otp/request').send({ mobile }).expect(200);
    const res = await http().post('/auth/otp/verify').send({ mobile, code: '۱۱۱۱۱' }).expect(200);
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? [])[0]!.split(';')[0]!;
    const me = await http().get('/me').set('Cookie', cookie).expect(200);
    expect(me.body.mobile).toBe('09000000002');
    expect(me.body.workspaces).toEqual(['company']);
  });

  it('enforces the resend interval', async () => {
    await clearOtp('09000000011');
    await http().post('/auth/otp/request').send({ mobile: '09000000011' }).expect(200);
    await http().post('/auth/otp/request').send({ mobile: '09000000011' }).expect(429);
  });

  it('locks a code after 5 wrong attempts', async () => {
    const mobile = '09000000012';
    await clearOtp(mobile);
    await http().post('/auth/otp/request').send({ mobile }).expect(200);
    for (let i = 0; i < 5; i++) await http().post('/auth/otp/verify').send({ mobile, code: '22222' }).expect(401);
    await http().post('/auth/otp/verify').send({ mobile, code: '11111' }).expect(401);
  });

  it('answers the same for unknown numbers (no account discovery)', async () => {
    const mobile = '09129999999';
    await clearOtp(mobile);
    const res = await http().post('/auth/otp/request').send({ mobile }).expect(200);
    expect(res.body).toEqual({ resendAfter: 60, expiresIn: 120 });
    await http().post('/auth/otp/verify').send({ mobile, code: '11111' }).expect(401);
  });

  it('logs out and revokes the session', async () => {
    const cookie = await signIn('09000000014');
    await http().post('/auth/logout').set('Cookie', cookie).expect(200);
    await http().get('/me').set('Cookie', cookie).expect(401);
  });

  it('refuses state-changing requests from a foreign origin', async () => {
    await http().post('/auth/otp/request').set('Origin', 'https://evil.example').send({ mobile: '09000000001' }).expect(403);
  });

  it('records sign-ins in the audit log', async () => {
    const cookie = await signIn('09000000013');
    const me = await http().get('/me').set('Cookie', cookie).expect(200);
    const n = await prisma.client.auditLog.count({ where: { actorId: me.body.id, action: 'user.signed_in' } });
    expect(n).toBeGreaterThan(0);
  });
});

describe('company sign-up', () => {
  const details = { fullName: 'کاربر   ثبت‌نامی', companyName: ' شرکت ثبت‌نامی آزمایشی ' };

  it('creates a level-1 company owned by the new user and signs them in', async () => {
    const mobile = '09000000501';
    await clearOtp(mobile);
    await http().post('/auth/otp/request').send({ mobile, purpose: 'register' }).expect(200);
    const res = await http().post('/auth/register').send({ ...details, mobile, code: '11111' }).expect(200);
    expect(res.body).toEqual({ created: true });
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('radar_session='))!.split(';')[0]!;
    const me = await http().get('/me').set('Cookie', cookie).expect(200);
    expect(me.body.fullName).toBe('کاربر ثبت‌نامی');
    expect(me.body.roles).toEqual(['company_member']);
    expect(me.body.company.name).toBe('شرکت ثبت‌نامی آزمایشی');
    expect(me.body.workspaces[0]).toBe('company');
    const member = await prisma.client.companyMember.findFirstOrThrow({ where: { user: { mobile } }, include: { company: { include: { enrollments: true } } } });
    expect(member.memberRole).toBe('owner');
    expect(member.company.enrollments).toHaveLength(0);
    const audit = await prisma.client.auditLog.findFirst({ where: { action: 'user.registered', entityId: member.companyId } });
    expect(audit?.actorId).toBe(member.userId);
  });

  it('signs an existing number in without changing its account or company', async () => {
    const mobile = '09000000001';
    await clearOtp(mobile);
    const before = await prisma.client.user.findUniqueOrThrow({ where: { mobile }, include: { companyMembers: true } });
    await http().post('/auth/otp/request').send({ mobile, purpose: 'register' }).expect(200);
    const res = await http().post('/auth/register').send({ ...details, mobile, code: '11111' }).expect(200);
    expect(res.body).toEqual({ created: false });
    const after = await prisma.client.user.findUniqueOrThrow({ where: { mobile }, include: { companyMembers: true } });
    expect(after.fullName).toBe(before.fullName);
    expect(after.companyMembers).toHaveLength(before.companyMembers.length);
  });

  it('refuses a wrong code and creates nothing', async () => {
    const mobile = '09000000502';
    await clearOtp(mobile);
    await http().post('/auth/otp/request').send({ mobile, purpose: 'register' }).expect(200);
    await http().post('/auth/register').send({ ...details, mobile, code: '22222' }).expect(401);
    expect(await prisma.client.user.findUnique({ where: { mobile } })).toBeNull();
  });

  it('validates the form with Persian messages', async () => {
    const res = await http().post('/auth/register').send({ mobile: '09000000503', code: '11111', fullName: ' ', companyName: 'ش' }).expect(400);
    expect(JSON.stringify(res.body)).toContain('نام و نام خانوادگی');
  });

  it('does not let a disabled account in through sign-up', async () => {
    const mobile = '09000000504';
    await prisma.client.user.upsert({ where: { mobile }, update: { status: 'inactive' }, create: { mobile, fullName: 'غیرفعال', status: 'inactive' } });
    await clearOtp(mobile);
    await http().post('/auth/otp/request').send({ mobile, purpose: 'register' }).expect(200);
    await http().post('/auth/register').send({ ...details, mobile, code: '11111' }).expect(401);
  });
});

describe('workspace navigation from the capability engine', () => {
  const cases: [string, string, number][] = [
    ['09000000001', 'company', 6],
    ['09000000011', 'coach', 5],
    ['09000000012', 'mentor', 4],
    ['09000000013', 'mentor', 2],
    ['09000000014', 'council', 3],
    ['09000000021', 'admin', 8],
    ['09000000022', 'admin', 3],
  ];
  it.each(cases)('%s in %s sees %i modules', async (mobile, ws, count) => {
    const cookie = await signIn(mobile);
    const res = await http().get(`/me/navigation?workspace=${ws}`).set('Cookie', cookie).expect(200);
    expect(res.body.items).toHaveLength(count);
  });

  it('a company user cannot open the admin workspace by URL or API', async () => {
    const cookie = await signIn('09000000003');
    await http().get('/me/navigation?workspace=admin').set('Cookie', cookie).expect(403);
    await http().get('/me/navigation?workspace=coach').set('Cookie', cookie).expect(403);
  });

  it('gates the Learning Center for a level-1 company with a CTA to the application', async () => {
    const cookie = await signIn('09000000001');
    const res = await http().get('/me/navigation?workspace=company').set('Cookie', cookie).expect(200);
    expect(res.body.lifecycle).toBe('registered');
    const learning = res.body.items.find((i: { key: string }) => i.key === 'company.learning');
    expect(learning.state).toBe('preview');
    expect(learning.gate.cta.href).toBe('/workspace/company/application');
  });

  it('graduated company sees archived modules', async () => {
    const cookie = await signIn('09000000004');
    const res = await http().get('/me/navigation?workspace=company').set('Cookie', cookie).expect(200);
    expect(res.body.lifecycle).toBe('graduated');
    expect(res.body.items.find((i: { key: string }) => i.key === 'company.tasks').state).toBe('archived');
  });

  it('respects feature flags per workspace', async () => {
    await prisma.client.moduleActivation.create({ data: { moduleKey: 'calendar', workspace: 'coach', enabled: false } });
    try {
      const cookie = await signIn('09000000031');
      const res = await http().get('/me/navigation?workspace=coach').set('Cookie', cookie).expect(200);
      expect(res.body.items.map((i: { key: string }) => i.key)).not.toContain('coach.meetings');
    } finally {
      await prisma.client.moduleActivation.deleteMany({ where: { moduleKey: 'calendar' } });
    }
  });

  it('saves personal appearance preferences', async () => {
    const cookie = await signIn('09000000031');
    await http().patch('/me/preferences').set('Cookie', cookie).send({ theme: 'dark', density: 'compact' }).expect(200);
    const me = await http().get('/me').set('Cookie', cookie).expect(200);
    expect(me.body.preferences).toMatchObject({ theme: 'dark', density: 'compact' });
    await http().patch('/me/preferences').set('Cookie', cookie).send({ theme: 'purple' }).expect(400);
  });
});

describe('public website content (cms)', () => {
  it('serves the home content and only published home FAQ, without a session', async () => {
    const res = await http().get('/content/home').expect(200);
    expect(res.body.content.hero.title).toBeTruthy();
    expect(res.body.faq.length).toBeGreaterThan(0);
    expect(res.body.faq[0]).toEqual({ id: expect.any(String), question: expect.any(String), answer: expect.any(String) });
  });

  it('requires a session to edit', () => http().put('/content/home').send({}).expect(401));

  it('refuses an admin without the content permission', async () => {
    const cookie = await signIn('09000000022');
    await http().put('/content/home').set('Cookie', cookie).send({}).expect(403);
  });

  it('saves a new version, keeps history, audits it, and refuses a stale save', async () => {
    const cookie = await signIn('09000000021');
    const before = (await http().get('/content/home').expect(200)).body;
    const content = { ...before.content, hero: { ...before.content.hero, title: 'عنوان آزمایشی نسخه‌ی جدید' } };

    // Unsafe links never reach the database.
    const bad = { ...content, hero: { ...content.hero, primaryCta: { label: 'x', href: 'javascript:alert(1)' } } };
    await http().put('/content/home').set('Cookie', cookie).send({ content: bad, expectedVersion: before.version }).expect(400);

    const saved = await http().put('/content/home').set('Cookie', cookie).send({ content, expectedVersion: before.version }).expect(200);
    expect(saved.body.version).toBe(before.version + 1);
    const after = (await http().get('/content/home').expect(200)).body;
    expect(after.content.hero.title).toBe('عنوان آزمایشی نسخه‌ی جدید');

    await http().put('/content/home').set('Cookie', cookie).send({ content, expectedVersion: before.version }).expect(409);
    expect(await prisma.client.contentBlockVersion.count({ where: { key: 'home' } })).toBe(saved.body.version);
    expect(await prisma.client.auditLog.count({ where: { action: 'content.published', entityId: 'home' } })).toBeGreaterThan(0);

    // Restore the default so the public site keeps its placeholder copy.
    await prisma.client.contentBlock.delete({ where: { key: 'home' } });
  });
});

describe('public programs', () => {
  it('lists only upcoming and ongoing programs, with the application window computed', async () => {
    const draft = await prisma.client.program.create({ data: { title: 'پیش‌نویس پنهان', status: 'draft' } });
    try {
      const res = await http().get('/programs/public').expect(200);
      const titles = res.body.map((p: { title: string }) => p.title);
      expect(titles).not.toContain('پیش‌نویس پنهان');
      const open = res.body.find((p: { status: string }) => p.status === 'upcoming');
      expect(open.applicationOpen).toBe(true);
      expect(open.startsOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const ongoing = res.body.find((p: { status: string }) => p.status === 'ongoing');
      expect(ongoing.applicationOpen).toBe(false);
      expect(res.body.map((p: { status: string }) => p.status)).not.toContain('completed');
      // The open call is listed first.
      expect(res.body[0].applicationOpen).toBe(true);

      const all = await http().get('/programs/public?scope=all').expect(200);
      expect(all.body.map((p: { status: string }) => p.status)).toContain('completed');
      expect(all.body.map((p: { title: string }) => p.title)).not.toContain('پیش‌نویس پنهان');
    } finally {
      await prisma.client.program.delete({ where: { id: draft.id } });
    }
  });
});

describe('public program details', () => {
  it('finds a program by slug or id, with validated public info', async () => {
    const bySlug = await http().get('/programs/public/next-export-acceleration').expect(200);
    expect(bySlug.body.path).toBe('next-export-acceleration');
    expect(bySlug.body.eligibility.length).toBeGreaterThan(0);
    expect(bySlug.body.description).toContain('\n\n');
    await http().get(`/programs/public/${bySlug.body.id}`).expect(200);
  });

  it('hides drafts and archived programs, and malformed info', async () => {
    const draft = await prisma.client.program.create({ data: { title: 'پیش‌نویس', status: 'draft', slug: 'hidden-draft' } });
    const archived = await prisma.client.program.create({ data: { title: 'بایگانی', status: 'archived', slug: 'hidden-archived' } });
    const broken = await prisma.client.program.create({ data: { title: 'داده‌ی خراب', status: 'upcoming', slug: 'broken-info', publicInfo: { eligibility: 'not a list' } } });
    try {
      await http().get('/programs/public/hidden-draft').expect(404);
      await http().get('/programs/public/hidden-archived').expect(404);
      await http().get(`/programs/public/${draft.id}`).expect(404);
      await http().get('/programs/public/no-such-program').expect(404);
      const res = await http().get('/programs/public/broken-info').expect(200);
      expect(res.body).toMatchObject({ description: null, eligibility: [] });
    } finally {
      await prisma.client.program.deleteMany({ where: { id: { in: [draft.id, archived.id, broken.id] } } });
    }
  });
});

describe('public pages, news, resources and FAQ (cms)', () => {
  it('serves page blocks with defaults, and 404 for unknown keys', async () => {
    const about = await http().get('/content/about').expect(200);
    expect(about.body.version).toBe(0);
    expect(about.body.content.sections.length).toBeGreaterThan(0);
    const contact = await http().get('/content/contact').expect(200);
    // Organizational facts are never invented.
    expect(contact.body.content.phone).toBeNull();
    await http().get('/content/nope').expect(404);
  });

  it('saves a page block with validation and version checks', async () => {
    const cookie = await signIn('09000000021');
    const { content } = (await http().get('/content/contact').expect(200)).body;
    await http().put('/content/contact').set('Cookie', cookie).send({ content: { ...content, email: 'bad' }, expectedVersion: 0 }).expect(400);
    await http().put('/content/contact').set('Cookie', cookie).send({ content: { ...content, email: 'info@example.org' }, expectedVersion: 0 }).expect(200);
    expect((await http().get('/content/contact').expect(200)).body.content.email).toBe('info@example.org');
    await http().put('/content/nope').set('Cookie', cookie).send({ content: {}, expectedVersion: 0 }).expect(404);
    await prisma.client.contentBlock.delete({ where: { key: 'contact' } });
  });

  it('lists the whole published FAQ with categories', async () => {
    const res = await http().get('/faq').expect(200);
    expect(res.body.length).toBeGreaterThan((await http().get('/content/home')).body.faq.length);
    expect(res.body[0].category).toBeTruthy();
  });

  it('lists published articles only, newest first, filtered by type and paged', async () => {
    const future = await prisma.client.article.create({ data: { slug: 'scheduled', type: 'news', title: 'زمان‌بندی‌شده', excerpt: 'x', body: 'x', status: 'published', publishedAt: new Date(Date.now() + 86_400_000) } });
    try {
      const all = (await http().get('/articles').expect(200)).body;
      const slugs = all.items.map((a: { slug: string }) => a.slug);
      expect(slugs).not.toContain('test-draft');
      expect(slugs).not.toContain('scheduled');
      const dates = all.items.map((a: { publishedAt: string }) => a.publishedAt);
      expect([...dates].sort().reverse()).toEqual(dates);
      const news = (await http().get('/articles?type=news').expect(200)).body;
      expect(news.items.every((a: { type: string }) => a.type === 'news')).toBe(true);
      expect((await http().get('/articles?page=99').expect(200)).body.items).toEqual([]);
      await http().get('/articles/scheduled').expect(404);
      await http().get('/articles/test-draft').expect(404);
      const one = (await http().get('/articles/test-news-1').expect(200)).body;
      expect(one.readingMinutes).toBeGreaterThanOrEqual(1);
      expect(one.related.every((a: { type: string; slug: string }) => a.type === 'news' && a.slug !== 'test-news-1')).toBe(true);
    } finally {
      await prisma.client.article.delete({ where: { id: future.id } });
    }
  });

  it('lists published resources, optionally by kind', async () => {
    const all = (await http().get('/resources').expect(200)).body;
    expect(all.length).toBeGreaterThan(1);
    const videos = (await http().get('/resources?kind=video').expect(200)).body;
    expect(videos.length).toBeGreaterThan(0);
    expect(videos.every((r: { kind: string }) => r.kind === 'video')).toBe(true);
  });
});

describe('admin users & access (Admin spec §5)', () => {
  const SUPER = '09000000021';
  const FINANCE = '09000000022';
  const USER_MANAGER = '09000000023';
  const idOf = async (mobile: string) => (await prisma.client.user.findUniqueOrThrow({ where: { mobile } })).id;

  it('needs users.view: a finance admin and a coach are refused', async () => {
    await http().get('/admin/users').set('Cookie', await signIn(FINANCE)).expect(403);
    await http().get('/admin/users').set('Cookie', await signIn('09000000011')).expect(403);
    await http().get('/admin/users').expect(401);
  });

  it('lists, searches and filters users with roles, company and profiles', async () => {
    const cookie = await signIn(SUPER);
    const all = await http().get('/admin/users').set('Cookie', cookie).expect(200);
    expect(all.body.pageSize).toBe(20);
    expect(all.body.counts.admins).toBeGreaterThanOrEqual(3);
    const byMobile = await http().get('/admin/users').query({ q: '۰۹۰۰۰۰۰۰۰۲۲' }).set('Cookie', cookie).expect(200);
    expect(byMobile.body.items).toHaveLength(1);
    expect(byMobile.body.items[0].profiles[0].name).toBe('مدیر مالی');
    const coaches = await http().get('/admin/users').query({ role: 'coach' }).set('Cookie', cookie).expect(200);
    expect(coaches.body.items.every((u: { roles: string[] }) => u.roles.includes('coach'))).toBe(true);
    const company = await http().get('/admin/users').query({ q: 'سطح ۱' }).set('Cookie', cookie).expect(200);
    expect(company.body.items[0].company.name).toContain('شرکت آزمایشی الف');
    await http().get('/admin/users').query({ role: 'king' }).set('Cookie', cookie).expect(400);
  });

  it('shows a user with effective permissions and activity', async () => {
    const cookie = await signIn(SUPER);
    const res = await http().get(`/admin/users/${await idOf(FINANCE)}`).set('Cookie', cookie).expect(200);
    expect(res.body.permissions).toEqual(['finance.view', 'finance.manage', 'finance.configure', 'finance.refund', 'finance.export', 'reports.view']);
    expect(res.body.activity.some((a: { action: string }) => a.action === 'user.signed_in')).toBe(true);
    await http().get('/admin/users/00000000-0000-0000-0000-000000000000').set('Cookie', cookie).expect(404);
  });

  it('a user manager creates a coach, edits and deactivates it, and the session ends', async () => {
    const cookie = await signIn(USER_MANAGER);
    const mobile = '09000000701';
    await prisma.client.user.deleteMany({ where: { mobile } });
    const created = await http().post('/admin/users').set('Cookie', cookie).send({ fullName: 'کوچ تازه', mobile, email: '', roles: ['coach'] }).expect(201);
    expect(created.body.roles).toEqual(['coach']);
    const dup = await http().post('/admin/users').set('Cookie', cookie).send({ fullName: 'دوباره', mobile, roles: ['coach'] }).expect(409);
    expect(dup.body.fields.mobile).toContain('حساب دیگری');
    const coachCookie = await signIn(mobile);
    await http().patch(`/admin/users/${created.body.id}`).set('Cookie', cookie).send({ fullName: 'کوچ ویرایش‌شده', email: 'Coach@Example.com' }).expect(200)
      .then((r) => expect(r.body.email).toBe('coach@example.com'));
    await http().put(`/admin/users/${created.body.id}/status`).set('Cookie', cookie).send({ status: 'inactive' }).expect(200);
    await http().get('/me').set('Cookie', coachCookie).expect(401);
    const log = await prisma.client.auditLog.findMany({ where: { entityType: 'user', entityId: created.body.id }, orderBy: { at: 'asc' } });
    expect(log.map((l) => l.action)).toEqual(['user.created', 'user.updated', 'user.status_changed']);
  });

  it('a user manager cannot touch admins, permissions or the admin role', async () => {
    const cookie = await signIn(USER_MANAGER);
    const finance = await idOf(FINANCE);
    await http().post('/admin/users').set('Cookie', cookie).send({ fullName: 'مدیر تازه', mobile: '09000000702', roles: ['admin'] }).expect(403);
    await http().put(`/admin/users/${finance}/status`).set('Cookie', cookie).send({ status: 'inactive' }).expect(403);
    await http().put(`/admin/users/${finance}/profiles`).set('Cookie', cookie).send({ profileIds: [] }).expect(403);
    await http().put(`/admin/users/${await idOf('09000000012')}/roles`).set('Cookie', cookie).send({ roles: ['mentor', 'admin'] }).expect(403);
    await http().post('/admin/permission-profiles').set('Cookie', cookie).send({ name: 'پروفایل تست', permissions: ['support.view'] }).expect(403);
  });

  it('nobody changes their own roles or status, and the last super admin stays', async () => {
    const cookie = await signIn(SUPER);
    const me = await idOf(SUPER);
    await http().put(`/admin/users/${me}/status`).set('Cookie', cookie).send({ status: 'inactive' }).expect(400);
    await http().put(`/admin/users/${me}/roles`).set('Cookie', cookie).send({ roles: ['admin'] }).expect(400);
  });

  it('only a super admin gives the super admin role', async () => {
    const mobile = '09000000703';
    await prisma.client.user.deleteMany({ where: { mobile } });
    const superCookie = await signIn(SUPER);
    const u = await http().post('/admin/users').set('Cookie', superCookie).send({ fullName: 'مدیر دوم', mobile, roles: ['admin'] }).expect(201);
    const fullProfile = await prisma.client.permissionProfile.findUniqueOrThrow({ where: { key: 'full_admin' } });
    await http().put(`/admin/users/${u.body.id}/profiles`).set('Cookie', superCookie).send({ profileIds: [fullProfile.id] }).expect(200);
    const adminCookie = await signIn(mobile);
    const coach = await idOf('09000000011');
    await http().put(`/admin/users/${coach}/roles`).set('Cookie', adminCookie).send({ roles: ['coach', 'super_admin'] }).expect(403);
    const ok = await http().put(`/admin/users/${coach}/roles`).set('Cookie', adminCookie).send({ roles: ['coach', 'mentor'] }).expect(200);
    expect(ok.body.roles.sort()).toEqual(['coach', 'mentor']);
    await http().put(`/admin/users/${coach}/roles`).set('Cookie', adminCookie).send({ roles: ['coach'] }).expect(200);
    // Removing the admin role drops the profiles too.
    await http().put(`/admin/users/${u.body.id}/roles`).set('Cookie', superCookie).send({ roles: ['coach'] }).expect(200)
      .then((r) => expect(r.body.profiles).toEqual([]));
    await http().get('/admin/users').set('Cookie', adminCookie).expect(403);
  });

  it('profiles: list with holders, create, edit with a version check, audited', async () => {
    const cookie = await signIn(SUPER);
    const list = await http().get('/admin/permission-profiles').set('Cookie', cookie).expect(200);
    expect(list.body.find((p: { key: string }) => p.key === 'financial_admin').holders).toBeGreaterThanOrEqual(1);
    const name = `پشتیبانی ${Date.now()}`;
    const created = await http().post('/admin/permission-profiles').set('Cookie', cookie).send({ name, permissions: ['support.manage'] }).expect(201);
    expect(created.body.permissions).toEqual(['support.view', 'support.manage']);
    expect(created.body.system).toBe(false);
    await http().post('/admin/permission-profiles').set('Cookie', cookie).send({ name, permissions: ['support.view'] }).expect(409);
    const edited = await http().put(`/admin/permission-profiles/${created.body.id}`).set('Cookie', cookie)
      .send({ name, permissions: ['support.manage', 'reports.view'], expectedUpdatedAt: created.body.updatedAt }).expect(200);
    await http().put(`/admin/permission-profiles/${created.body.id}`).set('Cookie', cookie)
      .send({ name, permissions: ['support.view'], expectedUpdatedAt: created.body.updatedAt }).expect(409);
    expect(edited.body.permissions).toEqual(['support.view', 'support.manage', 'reports.view']);
    const audit = await prisma.client.auditLog.findFirst({ where: { action: 'permission_profile.updated', entityId: created.body.id } });
    expect(audit?.data).toMatchObject({ before: { permissions: ['support.view', 'support.manage'] } });
  });

  it('me lists the effective admin permissions', async () => {
    const res = await http().get('/me').set('Cookie', await signIn(FINANCE)).expect(200);
    expect(res.body.adminPermissions).toEqual(['finance.view', 'finance.manage', 'finance.configure', 'finance.refund', 'finance.export', 'reports.view']);
  });
});


describe('admin programs (Admin spec §4.1–4.2)', () => {
  const SUPER = '09000000021';
  const FINANCE = '09000000022';
  const v = (b: { updatedAt: string }) => ({ expectedUpdatedAt: b.updatedAt });

  it('builds a program step by step, guards publishing and audits each change', async () => {
    const cookie = await signIn(SUPER);
    const slug = `api-${Date.now()}`;
    let p = await http().post('/admin/programs').set('Cookie', cookie)
      .send({ title: 'برنامه‌ی تست API', slug, summary: '', description: '', eligibility: [] }).expect(201);
    expect(p.body.status).toBe('draft');
    expect(p.body.leads.map((l: { fullName: string }) => l.fullName)).toEqual(['مدیر ارشد آزمایشی']);
    expect(p.body.readiness.find((r: { key: string }) => r.key === 'summary').ok).toBe(false);
    // Publishing a half-built draft is refused.
    await http().put(`/admin/programs/${p.body.id}/status`).set('Cookie', cookie).send({ status: 'upcoming', ...v(p.body) }).expect(400);
    // A second program cannot take the same address.
    await http().post('/admin/programs').set('Cookie', cookie).send({ title: 'دیگری', slug, summary: '', description: '', eligibility: [] }).expect(409)
      .then((r) => expect(r.body.fields.slug).toBeDefined());

    p = await http().put(`/admin/programs/${p.body.id}/general`).set('Cookie', cookie)
      .send({ title: 'برنامه‌ی تست API', slug, summary: 'خلاصه', description: 'توضیح', eligibility: ['شرط'], ...v(p.body) }).expect(200);
    p = await http().put(`/admin/programs/${p.body.id}/schedule`).set('Cookie', cookie)
      .send({ startsOn: '2030-04-21', endsOn: '2030-10-22', applyFrom: '2030-03-21', applyUntil: '2030-04-09', ...v(p.body) }).expect(200);
    // The application window covers whole Tehran days.
    expect(p.body.applyUntil).toBe('2030-04-09');
    const row = await prisma.client.program.findUnique({ where: { id: p.body.id } });
    expect(row!.applyUntil!.toISOString()).toBe('2030-04-09T20:29:59.999Z');
    const stale = p.body;
    p = await http().put(`/admin/programs/${p.body.id}/capacity`).set('Cookie', cookie)
      .send({ capacity: '۲۰', priceKind: 'paid', priceToman: '1,500,000', ...v(p.body) }).expect(200);
    expect(p.body.priceIrr).toBe(15_000_000);
    // An edit based on an older version is refused.
    await http().put(`/admin/programs/${p.body.id}/capacity`).set('Cookie', cookie).send({ capacity: '5', priceKind: 'free', priceToman: '', ...v(stale) }).expect(409);

    const candidates = await http().get('/admin/programs/staff-candidates').set('Cookie', cookie).expect(200);
    const coach = candidates.body.find((c: { fullName: string }) => c.fullName === 'کوچ آزمایشی');
    const finance = candidates.body.find((c: { fullName: string }) => c.fullName === 'مدیر مالی آزمایشی');
    expect(coach.roles).toEqual(['coach']);
    // Someone without the coach role cannot be added as a coach.
    await http().put(`/admin/programs/${p.body.id}/staff`).set('Cookie', cookie).send({ staff: [{ userId: finance.id, role: 'coach' }], ...v(p.body) }).expect(400);
    const lead = p.body.staff[0];
    p = await http().put(`/admin/programs/${p.body.id}/staff`).set('Cookie', cookie)
      .send({ staff: [{ userId: lead.id, role: 'admin' }, { userId: coach.id, role: 'coach' }], ...v(p.body) }).expect(200);
    expect(p.body.staffCounts.coach).toBe(1);

    p = await http().put(`/admin/programs/${p.body.id}/status`).set('Cookie', cookie).send({ status: 'upcoming', ...v(p.body) }).expect(200);
    await http().get(`/programs/public/${slug}`).expect(200);
    // Skipping a lifecycle step is refused; a public program cannot lose its lead.
    await http().put(`/admin/programs/${p.body.id}/status`).set('Cookie', cookie).send({ status: 'archived', ...v(p.body) }).expect(400);
    await http().put(`/admin/programs/${p.body.id}/staff`).set('Cookie', cookie).send({ staff: [{ userId: coach.id, role: 'coach' }], ...v(p.body) }).expect(400);

    const actions = (await prisma.client.auditLog.findMany({ where: { entityType: 'program', entityId: p.body.id }, orderBy: { at: 'asc' } })).map((a) => a.action);
    expect(actions).toEqual(['program.created', 'program.general_updated', 'program.schedule_updated', 'program.capacity_updated', 'program.staff_changed', 'program.status_changed']);
    expect(p.body.activity[0].action).toBe('program.status_changed');
  });

  it('archived programs are read-only until restored', async () => {
    const cookie = await signIn(SUPER);
    const id = '00000000-0000-4000-8000-000000000003';
    let p = await http().get(`/admin/programs/${id}`).set('Cookie', cookie).expect(200);
    p = await http().put(`/admin/programs/${id}/status`).set('Cookie', cookie).send({ status: 'archived', ...v(p.body) }).expect(200);
    await http().put(`/admin/programs/${id}/capacity`).set('Cookie', cookie).send({ capacity: '10', priceKind: 'unset', priceToman: '', ...v(p.body) }).expect(400);
    await http().get('/programs/public/past-cohort').expect(404);
    await http().put(`/admin/programs/${id}/status`).set('Cookie', cookie).send({ status: 'completed', ...v(p.body) }).expect(200);
    await http().get('/programs/public/past-cohort').expect(200);
  });

  it('needs programs.view to read and programs.manage to write', async () => {
    const finance = await signIn(FINANCE);
    await http().get('/admin/programs').set('Cookie', finance).expect(403);
    const list = await http().get('/admin/programs?status=draft').set('Cookie', await signIn(SUPER)).expect(200);
    expect(list.body.items.every((i: { status: string }) => i.status === 'draft')).toBe(true);
    expect(list.body.counts.all).toBeGreaterThanOrEqual(4);
  });
});

describe('form templates (Admin spec §4.5, §10.5)', () => {
  const SUPER = '09000000021';
  const FINANCE = '09000000022';
  const v = (b: { updatedAt: string }) => ({ expectedUpdatedAt: b.updatedAt });
  const definition = (label: string) => ({
    scoring: { min: 1, max: 5 },
    sections: [
      {
        id: 'secaaaa1',
        title: 'ارزیابی',
        fields: [
          { id: 'critaaa1', type: 'score', label, required: true, weight: 2 },
          { id: 'noteaaa1', type: 'long_text', label: 'یادداشت', required: false },
        ],
      },
    ],
  });

  it('drafts, publishes immutable versions and audits them', async () => {
    const cookie = await signIn(SUPER);
    let t = await http().post('/admin/templates').set('Cookie', cookie).send({ name: 'قالب تست API', purpose: 'interview', description: '' }).expect(201);
    expect(t.body.latestVersion).toBeNull();
    expect(t.body.unpublishedChanges).toBe(true);
    // An empty form cannot be published.
    await http().post(`/admin/templates/${t.body.id}/versions`).set('Cookie', cookie).send({ ...v(t.body) }).expect(400);
    // Invalid definitions are refused (a choice question needs two options).
    await http().put(`/admin/templates/${t.body.id}/draft`).set('Cookie', cookie)
      .send({ definition: { scoring: { min: 1, max: 5 }, sections: [{ id: 'secaaaa1', title: 'ب', fields: [{ id: 'chaaaaa1', type: 'single_choice', label: 'پ', required: true, options: [] }] }] }, ...v(t.body) })
      .expect(400);

    t = await http().put(`/admin/templates/${t.body.id}/draft`).set('Cookie', cookie).send({ definition: definition('آمادگی صادراتی'), ...v(t.body) }).expect(200);
    const stale = t.body;
    t = await http().post(`/admin/templates/${t.body.id}/versions`).set('Cookie', cookie).send({ note: 'نسخه‌ی اول', ...v(t.body) }).expect(201);
    expect(t.body.latestVersion).toBe(1);
    expect(t.body.unpublishedChanges).toBe(false);
    expect(t.body.versions[0].publishedBy.fullName).toBe('مدیر ارشد آزمایشی');
    // Publishing an unchanged draft again, or from a stale page, is refused.
    await http().post(`/admin/templates/${t.body.id}/versions`).set('Cookie', cookie).send({ ...v(t.body) }).expect(400);
    await http().put(`/admin/templates/${t.body.id}/draft`).set('Cookie', cookie).send({ definition: definition('x'), ...v(stale) }).expect(409);

    // Editing the draft never changes a published version.
    t = await http().put(`/admin/templates/${t.body.id}/draft`).set('Cookie', cookie).send({ definition: definition('آمادگی صادراتی (ویرایش)'), ...v(t.body) }).expect(200);
    expect(t.body.unpublishedChanges).toBe(true);
    t = await http().post(`/admin/templates/${t.body.id}/versions`).set('Cookie', cookie).send({ ...v(t.body) }).expect(201);
    const v1 = await http().get(`/admin/templates/${t.body.id}/versions/1`).set('Cookie', cookie).expect(200);
    expect(v1.body.definition.sections[0].fields[0].label).toBe('آمادگی صادراتی');
    expect(t.body.versions.map((x: { number: number }) => x.number)).toEqual([2, 1]);

    // Duplicates copy the draft only.
    const copy = await http().post('/admin/templates').set('Cookie', cookie).send({ name: 'رونوشت قالب تست API', purpose: 'interview', description: '', copyOf: t.body.id }).expect(201);
    expect(copy.body.fieldCount).toBe(2);
    expect(copy.body.versions).toEqual([]);

    // Archived templates are read-only until restored.
    t = await http().put(`/admin/templates/${t.body.id}/status`).set('Cookie', cookie).send({ status: 'archived', ...v(t.body) }).expect(200);
    await http().put(`/admin/templates/${t.body.id}/draft`).set('Cookie', cookie).send({ definition: definition('y'), ...v(t.body) }).expect(400);
    t = await http().put(`/admin/templates/${t.body.id}/status`).set('Cookie', cookie).send({ status: 'active', ...v(t.body) }).expect(200);

    const actions = (await prisma.client.auditLog.findMany({ where: { entityType: 'form_template', entityId: t.body.id }, orderBy: { at: 'asc' } })).map((a) => a.action);
    expect(actions).toEqual(['form_template.created', 'form_template.published', 'form_template.published', 'form_template.archived', 'form_template.restored']);
  });

  it('needs templates.view to read and templates.manage to write', async () => {
    const finance = await signIn(FINANCE);
    await http().get('/admin/templates').set('Cookie', finance).expect(403);
    await http().post('/admin/templates').set('Cookie', finance).send({ name: 'نباید', purpose: 'other', description: '' }).expect(403);
    const list = await http().get('/admin/templates?status=all&purpose=interview').set('Cookie', await signIn(SUPER)).expect(200);
    expect(list.body.items.every((i: { purpose: string }) => i.purpose === 'interview')).toBe(true);
  });
});

describe('admission stages (Admin spec §4.3 B)', () => {
  const SUPER = '09000000021';
  const PROGRAM = '00000000-0000-4000-8000-000000000004';

  it('configures stages with published forms and thresholds on the form scale', async () => {
    const cookie = await signIn(SUPER);
    let t = await http().post('/admin/templates').set('Cookie', cookie).send({ name: 'قالب شورای تست', purpose: 'council', description: '' }).expect(201);
    t = await http().put(`/admin/templates/${t.body.id}/draft`).set('Cookie', cookie)
      .send({ definition: { scoring: { min: 1, max: 5 }, sections: [{ id: 'secaaaa1', title: 'الف', fields: [{ id: 'critaaa1', type: 'score', label: 'معیار', required: true }] }] }, expectedUpdatedAt: t.body.updatedAt })
      .expect(200);
    t = await http().post(`/admin/templates/${t.body.id}/versions`).set('Cookie', cookie).send({ expectedUpdatedAt: t.body.updatedAt }).expect(201);
    const versionId = (await http().get(`/admin/templates/${t.body.id}/versions/1`).set('Cookie', cookie).expect(200)).body.id;

    const first = await http().get(`/admin/programs/${PROGRAM}/admission`).set('Cookie', cookie).expect(200);
    expect(first.body.version).toBe('');
    expect(first.body.choices.some((c: { templateId: string }) => c.templateId === t.body.id)).toBe(true);
    const stages = first.body.stages.map((s: Record<string, unknown>) => {
      const { form: _f, staffCount: _c, ...rest } = s;
      return s.kind === 'council' ? { ...rest, formVersionId: versionId, acceptScore: 4, conditionalScore: 3.5 } : rest;
    });
    // Thresholds off the form's 1–5 scale are refused.
    const off = stages.map((s: { kind: string }) => (s.kind === 'council' ? { ...s, acceptScore: 8 } : s));
    await http().put(`/admin/programs/${PROGRAM}/admission`).set('Cookie', cookie).send({ stages: off, expectedVersion: '' }).expect(400)
      .then((r) => expect(r.body.fields['council.thresholds']).toBeDefined());
    // The council stage cannot be turned off.
    const noCouncil = stages.map((s: { kind: string }) => (s.kind === 'council' ? { ...s, enabled: false } : s));
    await http().put(`/admin/programs/${PROGRAM}/admission`).set('Cookie', cookie).send({ stages: noCouncil, expectedVersion: '' }).expect(400);

    const saved = await http().put(`/admin/programs/${PROGRAM}/admission`).set('Cookie', cookie).send({ stages, expectedVersion: '' }).expect(200);
    const council = saved.body.stages.find((s: { kind: string }) => s.kind === 'council');
    expect(council.form.templateName).toBe('قالب شورای تست');
    expect(council.acceptScore).toBe(4);
    expect(council.staffCount).toBe(0);
    expect(saved.body.missing.map((m: { kind: string }) => m.kind)).toEqual(['application', 'cv_review', 'initial_interview']);
    // A second save from the old page is refused.
    await http().put(`/admin/programs/${PROGRAM}/admission`).set('Cookie', cookie).send({ stages, expectedVersion: '' }).expect(409);
    const audit = await prisma.client.auditLog.findFirst({ where: { entityId: PROGRAM, action: 'program.admission_updated' } });
    expect((audit!.data as { changed: string[] }).changed).toEqual(['مصاحبه‌ی شورای راهبردی']);
  });
});

describe('companies and coach tags (Admin spec §6, D-05)', () => {
  const SUPER = '09000000021';
  const FINANCE = '09000000022';

  it('tags program coaches to an applicant and keeps the history', async () => {
    const cookie = await signIn(SUPER);
    const list = await http().get('/admin/companies?q=متقاضی').set('Cookie', cookie).expect(200);
    const company = list.body.items[0];
    expect(company.name).toBe('شرکت آزمایشی ب (متقاضی)');
    let d = await http().get(`/admin/companies/${company.id}`).set('Cookie', cookie).expect(200);
    const e = d.body.enrollments[0];
    expect(e.coachCandidates.map((c: { fullName: string }) => c.fullName).sort()).toEqual(['کوچ آزمایشی', 'کوچ و منتور آزمایشی']);
    const [a, b] = e.coachCandidates.map((c: { id: string }) => c.id);
    d = await http().put(`/admin/companies/enrollments/${e.id}/coaches`).set('Cookie', cookie).send({ coachIds: [a, b], expectedUpdatedAt: e.updatedAt }).expect(200);
    const e2 = d.body.enrollments[0];
    expect(e2.coaches).toHaveLength(2);
    // Someone who is not a coach of this program is refused; so is an old page.
    const finance = (await http().get('/admin/users?q=مالی').set('Cookie', cookie).expect(200)).body.items[0].id;
    await http().put(`/admin/companies/enrollments/${e.id}/coaches`).set('Cookie', cookie).send({ coachIds: [finance], expectedUpdatedAt: e2.updatedAt }).expect(400);
    await http().put(`/admin/companies/enrollments/${e.id}/coaches`).set('Cookie', cookie).send({ coachIds: [a], expectedUpdatedAt: e.updatedAt }).expect(409);
    d = await http().put(`/admin/companies/enrollments/${e.id}/coaches`).set('Cookie', cookie).send({ coachIds: [a], expectedUpdatedAt: e2.updatedAt }).expect(200);
    const e3 = d.body.enrollments[0];
    expect(e3.coaches.map((c: { id: string }) => c.id)).toEqual([a]);
    expect(e3.coachHistory.find((h: { coach: { id: string } }) => h.coach.id === b).until).not.toBeNull();
  });

  it('does not tag coaches to a registered company and needs companies.view', async () => {
    const cookie = await signIn(SUPER);
    const list = await http().get('/admin/companies?q=ثبت‌نام‌شده').set('Cookie', cookie).expect(200);
    const d = await http().get(`/admin/companies/${list.body.items[0].id}`).set('Cookie', cookie).expect(200);
    const e = d.body.enrollments[0];
    await http().put(`/admin/companies/enrollments/${e.id}/coaches`).set('Cookie', cookie).send({ coachIds: [], expectedUpdatedAt: e.updatedAt }).expect(400);
    await http().get('/admin/companies').set('Cookie', await signIn(FINANCE)).expect(403);
  });
});

describe('website & content admin (Admin spec §7, D-13)', () => {
  const SUPER = '09000000021';
  const FINANCE = '09000000022';
  const article = (slug: string, over: Record<string, unknown> = {}) => ({
    type: 'news',
    title: '[آزمایشی] خبر تست',
    slug,
    excerpt: '[آزمایشی] خلاصه.',
    body: '[آزمایشی] متن خبر.',
    tags: ['صادرات'],
    featured: false,
    status: 'draft',
    publishedAt: null,
    ...over,
  });

  it('scopes bearer requests to publishing and refuses manual takeover and revoked keys', async () => {
    const config = app.get<AppConfig>(APP_CONFIG);
    const prev = config.contentPublisher;
    const secret = randomBytes(32).toString('base64url');
    const auth = 'Bearer ' + secret;
    const path = '/v1/content/articles';
    const slug = 'key-' + Date.now().toString(36);
    const input = { article: article(slug) };
    const cookie = await signIn(SUPER);
    const actor = await prisma.client.user.findUniqueOrThrow({ where: { mobile: SUPER } });
    const keyHash = createHash('sha256').update(secret).digest('hex');
    try {
      config.contentPublisher = { actorId: actor.id, keyHash };
      await http().post(path).set('Authorization', 'Bearer ' + 'x'.repeat(43)).send(input).expect(401);
      await http().get('/admin/content/articles').set('Authorization', auth).expect(401);
      const a = (await http().post(path).set('Authorization', auth).send(input).expect(201)).body;
      const update = { input: { article: article(slug, { title: 'عنوان تازه' }) }, expectedUpdatedAt: a.updatedAt };
      await http().put(path).set('Authorization', auth).send(update).expect(200);
      const manual = article(slug + '-manual');
      const original = (await http().post('/admin/content/articles').set('Cookie', cookie).send(manual).expect(201)).body;
      await http().put(path).set('Authorization', auth).send({
        input: { article: manual }, expectedUpdatedAt: original.updatedAt,
      }).expect(403);
      delete config.contentPublisher;
      await http().post(path).set('Authorization', auth).send(input).expect(401);
    } finally {
      if (prev) config.contentPublisher = prev;
      else delete config.contentPublisher;
    }
  });

  it('checks publishing access, storage, scheduled visibility, duplicates and versions on the real HTTP pipeline', async () => {
    const path = '/v1/content/articles';
    const slug = 'api-' + Date.now().toString(36);
    const input = { article: article(slug) };
    const cookie = await signIn(SUPER);
    const send = () => http().post(path).set('Cookie', cookie);
    await http().post(path).send(input).expect(401);
    await http().post(path).set('Authorization', 'Bearer invalid').send(input).expect(401);
    await send().set('Authorization', 'Bearer invalid').send(input).expect(401);
    await send().set('Origin', 'https://other.invalid').send(input).expect(403);
    await http().post(path).set('Cookie', await signIn(FINANCE)).send(input).expect(403);
    await send().send({ article: article(slug, { coverFileId: '00000000-0000-4000-8000-000000000001' }) }).expect(400);
    await send().send({ article: article(slug, { status: 'published' }) }).expect(400);
    await send().send({ ...input, cover: { name: 'bad.png', base64: 'dGVzdA==' } }).expect(400);
    await send().send({ ...input, cover: { name: 'bad.png', base64: 'x'.repeat(900000) } }).expect(413);
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const cover = { name: 'cover.png', base64: png.toString('base64') };
    const later = new Date(Date.now() + 86400000).toISOString();
    const planned = { article: article(slug, { status: 'published', publishedAt: later }), cover };
    const created = (await send().send(planned).expect(201)).body;
    expect(created.coverFileId).toBeTruthy();
    await http().get('/articles/' + slug).expect(404);
    await send().send(planned).expect(409);
    const revision = { input: { article: article(slug, {
      status: 'published', publishedAt: new Date(Date.now() - 60000).toISOString(), featured: true,
    }) }, expectedUpdatedAt: created.updatedAt };
    const saved = (await http().put(path).set('Cookie', cookie).send(revision).expect(200)).body;
    expect(saved.coverFileId).toBe(created.coverFileId);
    await http().put(path).set('Cookie', cookie).send(revision).expect(409);
    await http().get('/articles/' + slug).expect(200);
    await http().get('/featured-images/' + created.coverFileId).expect(200);
    expect(await prisma.client.article.count({ where: { slug } })).toBe(1);
    expect(await prisma.client.auditLog.count({ where: { entityId: created.id, entityType: 'article' } })).toBe(2);
    await http().put(path).set('Cookie', cookie).send({ input, expectedUpdatedAt: saved.updatedAt }).expect(200);
    await http().get('/articles/' + slug).expect(404);
  });

  it('creates, schedules and publishes an article; a stale save and a taken slug are refused', async () => {
    const cookie = await signIn(SUPER);
    const slug = `t-${Date.now().toString(36)}`;
    await http().post('/admin/content/articles').set('Cookie', cookie).send(article(slug, { status: 'published' })).expect(400); // published needs a time
    const a = (await http().post('/admin/content/articles').set('Cookie', cookie).send(article(slug)).expect(201)).body;
    await http().post('/admin/content/articles').set('Cookie', cookie).send(article(slug)).expect(400);
    await http().get(`/articles/${slug}`).expect(404); // drafts are not public
    const later = new Date(Date.now() + 86_400_000).toISOString();
    const s = (await http().put(`/admin/content/articles/${a.id}`).set('Cookie', cookie).send({ article: article(slug, { status: 'published', publishedAt: later }), expectedUpdatedAt: a.updatedAt }).expect(200)).body;
    await http().get(`/articles/${slug}`).expect(404); // scheduled
    const list = (await http().get('/admin/content/articles?status=scheduled').set('Cookie', cookie).expect(200)).body;
    expect(list.items.map((x: { id: string }) => x.id)).toContain(a.id);
    await http().put(`/admin/content/articles/${a.id}`).set('Cookie', cookie).send({ article: article(slug), expectedUpdatedAt: a.updatedAt }).expect(409);
    const now = new Date(Date.now() - 1000).toISOString();
    const p = (await http().put(`/admin/content/articles/${a.id}`).set('Cookie', cookie).send({ article: article(slug, { status: 'published', publishedAt: now, featured: true }), expectedUpdatedAt: s.updatedAt }).expect(200)).body;
    expect(p.featured).toBe(true);
    await http().get(`/articles/${slug}`).expect(200);
    await http().put(`/admin/content/articles/${a.id}`).set('Cookie', cookie).send({ article: article(slug, { status: 'archived', publishedAt: now }), expectedUpdatedAt: p.updatedAt }).expect(200);
    await http().get(`/articles/${slug}`).expect(404);
    expect(await prisma.client.auditLog.count({ where: { entityId: a.id, action: { startsWith: 'article.' } } })).toBe(4);
  });

  it('edits and reorders the FAQ', async () => {
    const cookie = await signIn(SUPER);
    const f = (await http().post('/admin/content/faq').set('Cookie', cookie).send({ item: { question: '[آزمایشی] پرسش تست؟', answer: '[آزمایشی] پاسخ.', category: '', published: false, showOnHome: false } }).expect(201)).body;
    expect(f.category).toBeNull();
    const all = (await http().get('/admin/content/faq').set('Cookie', cookie).expect(200)).body as { id: string }[];
    expect(all.at(-1)!.id).toBe(f.id);
    const ids = [f.id, ...all.filter((x) => x.id !== f.id).map((x) => x.id)];
    const ordered = (await http().put('/admin/content/faq/order').set('Cookie', cookie).send({ ids }).expect(200)).body as { id: string }[];
    expect(ordered[0]!.id).toBe(f.id);
    await http().put('/admin/content/faq/order').set('Cookie', cookie).send({ ids: ids.slice(1) }).expect(409);
    const pub = (await http().get('/faq').expect(200)).body as { id: string }[];
    expect(pub.some((x) => x.id === f.id)).toBe(false); // unpublished stays private
    await prisma.client.faqItem.delete({ where: { id: f.id } });
  });

  it('receives contact messages, limits them per IP, and keeps them out of reach of other admins', async () => {
    await prisma.client.contactMessage.deleteMany({});
    const msg = { name: 'فرستنده‌ی آزمایشی', email: '', phone: '۰۹۱۲ ۰۰۰ ۰۰۰۰', topic: 'programs', message: 'پیام آزمایشی برای فرم تماس.' };
    await http().post('/contact').send({ ...msg, phone: '' }).expect(400); // email or phone
    await http().post('/contact').send(msg).expect(201);
    await http().post('/contact').send({ ...msg, website: 'http://spam' }).expect(201); // honeypot: same answer, nothing stored
    expect(await prisma.client.contactMessage.count()).toBe(1);
    for (let i = 0; i < 4; i++) await http().post('/contact').send(msg).expect(201);
    await http().post('/contact').send(msg).expect(429);

    const cookie = await signIn(SUPER);
    const page = (await http().get('/admin/content/messages').set('Cookie', cookie).expect(200)).body;
    expect(page.counts.new).toBe(5);
    expect(page.items[0].phone).toBe('09120000000');
    const opened = (await http().post(`/admin/content/messages/${page.items[0].id}/open`).set('Cookie', cookie).expect(200)).body;
    expect(opened.status).toBe('read');
    const done = (await http().put(`/admin/content/messages/${opened.id}`).set('Cookie', cookie).send({ status: 'answered', note: 'تماس گرفته شد.', expectedUpdatedAt: opened.updatedAt }).expect(200)).body;
    expect(done.handledBy.fullName).toBe('مدیر ارشد آزمایشی');
    await http().put(`/admin/content/messages/${opened.id}`).set('Cookie', cookie).send({ status: 'archived', note: null, expectedUpdatedAt: opened.updatedAt }).expect(409);
    await http().get('/admin/content/messages').set('Cookie', await signIn(FINANCE)).expect(403);
    await prisma.client.contactMessage.deleteMany({});
  });

  it('changes the visual identity only with readable colours and the brand permission', async () => {
    const cookie = await signIn(SUPER);
    const cur = (await http().get('/admin/content/brand').set('Cookie', cookie).expect(200)).body;
    const { logo: _logo, ...tokens } = cur.tokens;
    await http().put('/admin/content/brand').set('Cookie', cookie).send({ brand: { ...tokens, primaryText: '#FFFFFF' }, expectedUpdatedAt: cur.updatedAt }).expect(400); // white on #35BDD1 is 2.25:1
    const saved = (await http().put('/admin/content/brand').set('Cookie', cookie).send({ brand: { ...tokens, tagline: 'شعار آزمایشی' }, expectedUpdatedAt: cur.updatedAt }).expect(200)).body;
    expect((await http().get('/branding').expect(200)).body.tagline).toBe('شعار آزمایشی');
    expect(saved.tokens.logo).toEqual(cur.tokens.logo); // logo files are never touched here
    await http().put('/admin/content/brand').set('Cookie', cookie).send({ brand: tokens, expectedUpdatedAt: cur.updatedAt }).expect(409);
    await http().put('/admin/content/brand').set('Cookie', cookie).send({ brand: tokens, expectedUpdatedAt: saved.updatedAt }).expect(200);
    await http().get('/admin/content/brand').set('Cookie', await signIn(FINANCE)).expect(403);
  });

  it('rejects unauthorized and non-font brand uploads; arbitrary file ids are not public', async () => {
    const cookie = await signIn(SUPER);
    const before = (await http().get('/admin/content/brand').set('Cookie', cookie).expect(200)).body;
    const url = '/admin/content/brand/font?' + new URLSearchParams({ name: 'fake.woff2', variable: 'false', expectedUpdatedAt: before.updatedAt ?? 'none' });
    const data = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    await http().post(url).set('Content-Type', 'application/octet-stream').send(data).expect(401);
    await http().post(url).set('Cookie', await signIn(FINANCE)).set('Content-Type', 'application/octet-stream').send(data).expect(403);
    await http().post(url).set('Cookie', cookie).set('Content-Type', 'application/octet-stream').send(data).expect(400);
    const after = (await http().get('/admin/content/brand').set('Cookie', cookie).expect(200)).body;
    expect(after).toEqual(before);
    await http().get('/branding/font/00000000-0000-4000-8000-000000000001').expect(404);
  });

  it('uploads only authorized static brand logos and exposes only the assigned slot', async () => {
    const cookie = await signIn(SUPER);
    const before = (await http().get('/admin/content/brand').set('Cookie', cookie).expect(200)).body;
    const endpoint = '/admin/content/brand/logo/horizontal';
    const query = '?' + new URLSearchParams({ name: 'mark.svg', expectedUpdatedAt: before.updatedAt ?? 'none' });
    const good = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><rect width="40" height="20" fill="#35BDD1"/></svg>');
    const bad = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    await http().post(endpoint + query).set('Content-Type', 'application/octet-stream').send(good).expect(401);
    await http().post(endpoint + query).set('Cookie', await signIn(FINANCE)).set('Content-Type', 'application/octet-stream').send(good).expect(403);
    await http().post(endpoint + query).set('Cookie', cookie).set('Content-Type', 'application/octet-stream').send(bad).expect(400);
    const saved = (await http().post(endpoint + query).set('Cookie', cookie).set('Content-Type', 'application/octet-stream').send(good).expect(201)).body;
    expect(saved.tokens.logo.horizontal).toMatch(/^\/api\/branding\/logo\//);
    expect(saved.tokens.logo.vertical).toBe(before.tokens.logo.vertical);
    expect(saved.tokens.fontFamily).toBe(before.tokens.fontFamily);
    const publicPath = saved.tokens.logo.horizontal.replace(/^\/api/, '');
    const asset = await http().get(publicPath).expect(200);
    expect(asset.headers['content-type']).toContain('image/svg+xml');
    expect(asset.headers['content-security-policy']).toContain('sandbox');
    await http().post(endpoint + query).set('Cookie', cookie).set('Content-Type', 'application/octet-stream').send(good).expect(409);
    await http().delete(endpoint + '?' + new URLSearchParams({ expectedUpdatedAt: saved.updatedAt })).set('Cookie', cookie).expect(200);
    await http().get(publicPath).expect(404);
  });
});

describe('company workspace: dashboard, profile and team (Company spec §13.1–13.2)', () => {
  const uniq = () => `09${String(Date.now()).slice(-6)}${Math.floor(Math.random() * 900 + 100)}`;
  async function newCompany() {
    const mobile = uniq();
    await clearOtp(mobile);
    await http().post('/auth/otp/request').send({ mobile, purpose: 'register' }).expect(200);
    const res = await http().post('/auth/register').send({ fullName: 'مالک آزمایشی', companyName: '[آزمایشی] شرکت پروفایل', mobile, code: '11111' }).expect(200);
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('radar_session='))!.split(';')[0]!;
    return { mobile, cookie };
  }
  const profile = (over: Record<string, unknown> = {}) => ({
    name: '[آزمایشی] شرکت پروفایل',
    legalKind: 'company',
    nationalId: '',
    registrationNo: '',
    foundedYear: '۱۳۹۸',
    city: 'اصفهان',
    sector: 'صنایع غذایی',
    products: '[آزمایشی] محصول نمونه',
    businessModel: '[آزمایشی] فروش عمده',
    domesticMarket: '[آزمایشی] بازار داخلی',
    exportStatus: 'none',
    exportCountries: [],
    exportNote: '',
    phone: '۰۳۱-۳۲۱۲۳۴۵۶',
    email: '',
    website: '',
    address: '[آزمایشی] نشانی',
    representativeId: null,
    ...over,
  });

  it('a new company sees a level-1 dashboard; profile saves with completion, a stale save is refused', async () => {
    const { cookie } = await newCompany();
    const d = (await http().get('/workspace/company/dashboard').set('Cookie', cookie).expect(200)).body;
    expect(d.position).toBe('registered');
    expect(d.steps.map((s: { key: string }) => s.key)).toEqual(['profile', 'team', 'apply']);
    expect(d.steps[0].done).toBe(false);
    const p = (await http().get('/workspace/company/profile').set('Cookie', cookie).expect(200)).body;
    expect(p.edit).toBe('all');
    expect(p.completion.percent).toBeLessThan(100);
    const bad = await http().put('/workspace/company/profile').set('Cookie', cookie).send({ profile: profile({ nationalId: '123' }), expectedUpdatedAt: p.updatedAt }).expect(400);
    expect(bad.body.fields['profile.nationalId'] ?? bad.body.fields.nationalId).toBeTruthy();
    const team = (await http().get('/workspace/company/team').set('Cookie', cookie).expect(200)).body;
    const me = team.members[0];
    const nid = String(Date.now()).slice(-11).padStart(11, '1');
    const saved = (await http().put('/workspace/company/profile').set('Cookie', cookie).send({ profile: profile({ nationalId: nid, representativeId: me.userId }), expectedUpdatedAt: p.updatedAt }).expect(200)).body;
    expect(saved.profile.phone).toBe('03132123456');
    expect(saved.profile.foundedYear).toBe('1398');
    expect(saved.completion.percent).toBe(100);
    expect(saved.updatedBy.fullName).toBe('مالک آزمایشی');
    await http().put('/workspace/company/profile').set('Cookie', cookie).send({ profile: profile(), expectedUpdatedAt: p.updatedAt }).expect(409);
    const audit = await prisma.client.auditLog.findFirst({ where: { action: 'company.profile_updated', entityId: saved.id } });
    expect((audit?.data as { fields: string[] }).fields).toContain('nationalId');
    // Another company cannot take the same national ID.
    const other = await newCompany();
    const op = (await http().get('/workspace/company/profile').set('Cookie', other.cookie).expect(200)).body;
    await http().put('/workspace/company/profile').set('Cookie', other.cookie).send({ profile: profile({ nationalId: nid }), expectedUpdatedAt: op.updatedAt }).expect(400);
  });

  it('the owner adds, renames and removes members; members cannot manage the team; staff and other companies are refused', async () => {
    const { cookie } = await newCompany();
    const mobile = uniq();
    let team = (await http().post('/workspace/company/team').set('Cookie', cookie).send({ fullName: 'عضو آزمایشی', mobile, title: 'مدیر بازرگانی' }).expect(201)).body;
    expect(team.members).toHaveLength(2);
    const added = team.members.find((m: { mobile: string }) => m.mobile === mobile);
    expect(added.pending).toBe(true);
    expect(added.role).toBe('member');
    await http().post('/workspace/company/team').set('Cookie', cookie).send({ fullName: 'عضو آزمایشی', mobile, title: '' }).expect(400);
    await http().post('/workspace/company/team').set('Cookie', cookie).send({ fullName: 'کوچ', mobile: '09000000011', title: '' }).expect(400); // staff
    await http().post('/workspace/company/team').set('Cookie', cookie).send({ fullName: 'شرکت دیگر', mobile: '09000000001', title: '' }).expect(400); // another company

    // The new member signs in and lands in the same company, but cannot manage the team.
    const memberCookie = await signIn(mobile);
    const meRes = (await http().get('/me').set('Cookie', memberCookie).expect(200)).body;
    expect(meRes.workspaces).toEqual(['company']);
    const seen = (await http().get('/workspace/company/team').set('Cookie', memberCookie).expect(200)).body;
    expect(seen.canManage).toBe(false);
    expect(seen.members.find((m: { mobile: string }) => m.mobile === mobile).pending).toBe(false);
    await http().put(`/workspace/company/team/${added.id}`).set('Cookie', memberCookie).send({ title: 'x' }).expect(403);

    team = (await http().put(`/workspace/company/team/${added.id}`).set('Cookie', cookie).send({ title: 'مدیر صادرات' }).expect(200)).body;
    expect(team.members.find((m: { id: string }) => m.id === added.id).title).toBe('مدیر صادرات');
    const owner = team.members.find((m: { role: string }) => m.role === 'owner');
    await http().delete(`/workspace/company/team/${owner.id}`).set('Cookie', cookie).expect(400);
    team = (await http().delete(`/workspace/company/team/${added.id}`).set('Cookie', cookie).expect(200)).body;
    expect(team.members).toHaveLength(1);
    await http().get('/workspace/company/team').set('Cookie', memberCookie).expect(403);
  });

  it('applicants may change only contact details; staff have no company workspace', async () => {
    const cookie = await signIn('09000000002'); // seed applicant
    const p = (await http().get('/workspace/company/profile').set('Cookie', cookie).expect(200)).body;
    expect(p.edit).toBe('contact');
    const base = { ...p.profile, nationalId: p.profile.nationalId ?? '', registrationNo: p.profile.registrationNo ?? '', foundedYear: p.profile.foundedYear ?? '', city: p.profile.city ?? '', sector: p.profile.sector ?? '', products: p.profile.products ?? '', businessModel: p.profile.businessModel ?? '', domesticMarket: p.profile.domesticMarket ?? '', exportNote: p.profile.exportNote ?? '', phone: p.profile.phone ?? '', email: p.profile.email ?? '', website: p.profile.website ?? '', address: p.profile.address ?? '' };
    await http().put('/workspace/company/profile').set('Cookie', cookie).send({ profile: { ...base, products: '[آزمایشی] تغییر' }, expectedUpdatedAt: p.updatedAt }).expect(403);
    const ok = (await http().put('/workspace/company/profile').set('Cookie', cookie).send({ profile: { ...base, website: 'https://example.com' }, expectedUpdatedAt: p.updatedAt }).expect(200)).body;
    expect(ok.profile.website).toBe('https://example.com');
    const d = (await http().get('/workspace/company/dashboard').set('Cookie', cookie).expect(200)).body;
    expect(d.position).toBe('applicant');
    expect(d.stages[0].label).toBe('فرم درخواست');
    expect(JSON.stringify(d)).not.toMatch(/score|Score/);
    const coach = await signIn('09000000011');
    await http().get('/workspace/company/dashboard').set('Cookie', coach).expect(403);
  });
});

describe('company application: draft, autosave, submit with snapshot (Company spec §13.2 C, §16)', () => {
  const OPEN_PROGRAM = '00000000-0000-4000-8000-000000000002';
  const uniq = () => `09${String(Date.now()).slice(-6)}${Math.floor(Math.random() * 900 + 100)}`;
  async function readyCompany() {
    const mobile = uniq();
    await clearOtp(mobile);
    await http().post('/auth/otp/request').send({ mobile, purpose: 'register' }).expect(200);
    const res = await http().post('/auth/register').send({ fullName: 'مالک درخواست', companyName: '[آزمایشی] شرکت درخواست', mobile, code: '11111' }).expect(200);
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('radar_session='))!.split(';')[0]!;
    return { cookie };
  }
  async function completeProfile(cookie: string) {
    const p = (await http().get('/workspace/company/profile').set('Cookie', cookie).expect(200)).body;
    const team = (await http().get('/workspace/company/team').set('Cookie', cookie).expect(200)).body;
    const nid = `2${String(Date.now()).slice(-7)}${Math.floor(Math.random() * 900 + 100)}`;
    await http()
      .put('/workspace/company/profile')
      .set('Cookie', cookie)
      .send({
        profile: { name: '[آزمایشی] شرکت درخواست', legalKind: 'company', nationalId: nid, registrationNo: '', foundedYear: '1399', city: 'اصفهان', sector: 'فرش', products: '[آزمایشی] محصول', businessModel: '[آزمایشی] مدل', domesticMarket: '[آزمایشی] بازار', exportStatus: 'none', exportCountries: [], exportNote: '', phone: '03132123456', email: '', website: '', address: '[آزمایشی] نشانی', representativeId: team.members[0].userId },
        expectedUpdatedAt: p.updatedAt,
      })
      .expect(200);
  }
  const answers = { whyjoin: '[آزمایشی] انگیزه', goal: 'opt1x', tradecard: true, markets: ['opt2x'], owner: '[آزمایشی] مسئول', attend: true };

  it('starts a draft for the open call, hides score criteria, autosaves and refuses a stale save', async () => {
    const { cookie } = await readyCompany();
    const page = (await http().get('/workspace/company/application').set('Cookie', cookie).expect(200)).body;
    expect(page.canApply).toBe(true);
    expect(page.current).toBeNull();
    const open = page.openPrograms.find((p: { id: string }) => p.id === OPEN_PROGRAM);
    expect(open.formReady).toBe(true);
    // A program without a published form cannot be started.
    await http().post('/workspace/company/application').set('Cookie', cookie).send({ programId: '00000000-0000-4000-8000-000000000001' }).expect(400);
    const started = (await http().post('/workspace/company/application').set('Cookie', cookie).send({ programId: OPEN_PROGRAM }).expect(201)).body;
    const d = started.current;
    expect(d.status).toBe('draft');
    expect(JSON.stringify(d.form.definition)).not.toContain('"score"');
    expect(started.openPrograms).toEqual([]);
    await http().post('/workspace/company/application').set('Cookie', cookie).send({ programId: OPEN_PROGRAM }).expect(409);
    const saved = (await http().put(`/workspace/company/application/${d.id}`).set('Cookie', cookie).send({ answers: { ...answers, motivescore: 5, ghost: 'x' }, expectedUpdatedAt: d.updatedAt }).expect(200)).body;
    expect(saved.answers.whyjoin).toBe('[آزمایشی] انگیزه');
    expect(saved.answers.motivescore).toBeUndefined();
    expect(saved.answers.ghost).toBeUndefined();
    await http().put(`/workspace/company/application/${d.id}`).set('Cookie', cookie).send({ answers, expectedUpdatedAt: d.updatedAt }).expect(409);
  });

  it('submission needs a complete profile and answers, then freezes a snapshot and makes the company an applicant', async () => {
    const { cookie } = await readyCompany();
    const d = (await http().post('/workspace/company/application').set('Cookie', cookie).send({ programId: OPEN_PROGRAM }).expect(201)).body.current;
    const partial = (await http().put(`/workspace/company/application/${d.id}`).set('Cookie', cookie).send({ answers: { whyjoin: 'x' }, expectedUpdatedAt: d.updatedAt }).expect(200)).body;
    const noProfile = await http().post(`/workspace/company/application/${d.id}/submit`).set('Cookie', cookie).send({ expectedUpdatedAt: partial.updatedAt }).expect(400);
    expect(noProfile.body.code).toBe('profile');
    await completeProfile(cookie);
    const missing = await http().post(`/workspace/company/application/${d.id}/submit`).set('Cookie', cookie).send({ expectedUpdatedAt: partial.updatedAt }).expect(400);
    expect(missing.body.fields.goal).toBeTruthy();
    const full = (await http().put(`/workspace/company/application/${d.id}`).set('Cookie', cookie).send({ answers, expectedUpdatedAt: partial.updatedAt }).expect(200)).body;
    const after = (await http().post(`/workspace/company/application/${d.id}/submit`).set('Cookie', cookie).send({ expectedUpdatedAt: full.updatedAt }).expect(201)).body;
    expect(after.position).toBe('applicant');
    expect(after.canApply).toBe(false);
    expect(after.current.status).toBe('submitted');
    expect(after.current.submittedBy.fullName).toBe('مالک درخواست');
    expect(after.current.profile.city).toBe('اصفهان');
    // Later profile edits (contact only now) do not change the submitted snapshot.
    const p = (await http().get('/workspace/company/profile').set('Cookie', cookie).expect(200)).body;
    expect(p.edit).toBe('contact');
    await http().put('/workspace/company/profile').set('Cookie', cookie).send({ profile: { ...p.profile, registrationNo: '', exportNote: '', email: '', website: '', address: '[آزمایشی] نشانی تازه' }, expectedUpdatedAt: p.updatedAt }).expect(200);
    const again = (await http().get('/workspace/company/application').set('Cookie', cookie).expect(200)).body;
    expect(again.current.profile.address).toBe('[آزمایشی] نشانی');
    expect(again.current.history.map((h: { label: string }) => h.label)).toContain('درخواست ارسال شد و شرکت متقاضی شد');
    // Frozen: no more edits, no second submission.
    await http().put(`/workspace/company/application/${d.id}`).set('Cookie', cookie).send({ answers, expectedUpdatedAt: after.current.updatedAt }).expect(403);
    const dash = (await http().get('/workspace/company/dashboard').set('Cookie', cookie).expect(200)).body;
    expect(dash.position).toBe('applicant');
    const hist = await prisma.client.lifecycleHistory.findFirst({ where: { reason: 'application.submitted', enrollment: { programId: OPEN_PROGRAM, company: { name: '[آزمایشی] شرکت درخواست' } } }, orderBy: { at: 'desc' } });
    expect(hist?.toState).toBe('applicant:active');
    expect(await prisma.client.auditLog.count({ where: { action: 'application.submitted' } })).toBeGreaterThan(0);
  });

  it('file questions take only the allowed kinds, keep only own files and are linked on submission (P-35)', async () => {
    const { cookie } = await readyCompany();
    await completeProfile(cookie);
    const d = (await http().post('/workspace/company/application').set('Cookie', cookie).send({ programId: OPEN_PROGRAM }).expect(201)).body.current;
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
    const up = (field: string, name: string, body: Buffer, c = cookie) =>
      http().post(`/workspace/company/application/${d.id}/files?field=${field}&name=${encodeURIComponent(name)}`).set('Cookie', c).set('Content-Type', 'application/octet-stream').send(body);
    const first = await up('catalog', '../../کاتالوگ.pdf', pdf);
    expect(first.status, JSON.stringify(first.body)).toBe(201);
    const meta = first.body;
    expect(meta.kind).toBe('pdf');
    expect(meta.name).toBe('کاتالوگ.pdf');
    // A text file renamed to .pdf is refused: the type comes from the content.
    expect((await up('catalog', 'fake.pdf', Buffer.from('just text, not a pdf')).expect(400)).body.code).toBe('type');
    await up('whyjoin', 'a.pdf', pdf).expect(400);
    const saved = (await http().put(`/workspace/company/application/${d.id}`).set('Cookie', cookie).send({ answers: { ...answers, catalog: [meta.id, '11111111-1111-4111-8111-111111111111'] }, expectedUpdatedAt: d.updatedAt }).expect(200)).body;
    expect(saved.answers.catalog).toEqual([meta.id]);
    expect(saved.files[meta.id].name).toBe('کاتالوگ.pdf');
    const dl = await http().get(`/workspace/company/files/${meta.id}`).set('Cookie', cookie).expect(200);
    expect(dl.headers['content-type']).toBe('application/pdf');
    expect(dl.headers['content-disposition']).toContain('attachment');
    const other = await readyCompany();
    await http().get(`/workspace/company/files/${meta.id}`).set('Cookie', other.cookie).expect(404);
    await http().post(`/workspace/company/application/${d.id}/submit`).set('Cookie', cookie).send({ expectedUpdatedAt: saved.updatedAt }).expect(201);
    const row = await prisma.client.storedFile.findUnique({ where: { id: meta.id } });
    expect(row?.linkedType).toBe('application');
    expect(row?.linkedId).toBe(d.id);
  });

  it('company documents list general and application files, and only removable ones can be deleted (P-36)', async () => {
    const { cookie } = await readyCompany();
    await completeProfile(cookie);
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
    const post = (path: string, name: string, c = cookie, body = pdf) =>
      http().post(`${path}${path.includes('?') ? '&' : '?'}name=${encodeURIComponent(name)}`).set('Cookie', c).set('Content-Type', 'application/octet-stream').send(body);
    const empty = (await http().get('/workspace/company/documents').set('Cookie', cookie).expect(200)).body;
    expect(empty).toEqual({ documents: [], canUpload: true });
    const general = (await post('/workspace/company/documents', 'اساسنامه.pdf').expect(201)).body;

    const d = (await http().post('/workspace/company/application').set('Cookie', cookie).send({ programId: OPEN_PROGRAM }).expect(201)).body.current;
    const used = (await post(`/workspace/company/application/${d.id}/files?field=catalog`, 'catalog.pdf').expect(201)).body;
    // Uploaded for the draft but then replaced: not shown.
    await post(`/workspace/company/application/${d.id}/files?field=catalog`, 'old.pdf').expect(201);
    const saved = (await http().put(`/workspace/company/application/${d.id}`).set('Cookie', cookie).send({ answers: { ...answers, catalog: [used.id] }, expectedUpdatedAt: d.updatedAt }).expect(200)).body;

    type Doc = { id: string; name: string; source: string; canDelete: boolean; record: { label: string } | null; uploadedBy: string | null };
    let docs: Doc[] = (await http().get('/workspace/company/documents').set('Cookie', cookie).expect(200)).body.documents;
    expect(docs.map((x) => [x.name, x.source, x.canDelete])).toEqual([
      ['catalog.pdf', 'draft', false],
      ['اساسنامه.pdf', 'company', true],
    ]);
    expect(docs[0]!.record?.label).toContain('درخواست');
    expect(docs[1]!.uploadedBy).toBeTruthy();

    await http().post(`/workspace/company/application/${d.id}/submit`).set('Cookie', cookie).send({ expectedUpdatedAt: saved.updatedAt }).expect(201);
    docs = (await http().get('/workspace/company/documents').set('Cookie', cookie).expect(200)).body.documents;
    expect(docs.find((x) => x.id === used.id)?.source).toBe('application');
    // Application files belong to the submitted record and cannot be deleted.
    await http().delete(`/workspace/company/documents/${used.id}`).set('Cookie', cookie).expect(403);
    const other = await readyCompany();
    await http().delete(`/workspace/company/documents/${general.id}`).set('Cookie', other.cookie).expect(403);
    await http().get(`/workspace/company/files/${general.id}`).set('Cookie', other.cookie).expect(404);
    const after = (await http().delete(`/workspace/company/documents/${general.id}`).set('Cookie', cookie).expect(200)).body;
    expect(after.documents.map((x: Doc) => x.id)).toEqual([used.id]);
    await http().get(`/workspace/company/files/${general.id}`).set('Cookie', cookie).expect(404);
    expect((await post('/workspace/company/documents', 'note.pdf', cookie, Buffer.from('plain text')).expect(400)).body.code).toBe('type');

    // A graduated company keeps its documents readable but adds nothing new.
    const grad = await signIn('09000000004');
    expect((await http().get('/workspace/company/documents').set('Cookie', grad).expect(200)).body.canUpload).toBe(false);
    await post('/workspace/company/documents', 'x.pdf', grad).expect(403);
  });

  it('coaches see companies of their programs from application onwards, with notes and documents (P-37)', async () => {
    const { cookie } = await readyCompany();
    await completeProfile(cookie);
    const coach = await signIn('09000000011');
    const other = await signIn('09000000031'); // coach of the main program only
    const d = (await http().post('/workspace/company/application').set('Cookie', cookie).send({ programId: OPEN_PROGRAM }).expect(201)).body.current;
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
    const file = (await http().post(`/workspace/company/application/${d.id}/files?field=catalog&name=cat.pdf`).set('Cookie', cookie).set('Content-Type', 'application/octet-stream').send(pdf).expect(201)).body;
    const saved = (await http().put(`/workspace/company/application/${d.id}`).set('Cookie', cookie).send({ answers: { ...answers, catalog: [file.id] }, expectedUpdatedAt: d.updatedAt }).expect(200)).body;

    // A draft is the company's own: no coach sees the company yet.
    const before = (await http().get('/coach/companies').query({ q: '[آزمایشی] شرکت درخواست', status: 'admission' }).set('Cookie', coach).expect(200)).body;
    const seenBefore = before.items.length;
    await http().post(`/workspace/company/application/${d.id}/submit`).set('Cookie', cookie).send({ expectedUpdatedAt: saved.updatedAt }).expect(201);
    const after = (await http().get('/coach/companies').query({ status: 'admission', sort: 'recent' }).set('Cookie', coach).expect(200)).body;
    expect(after.counts.admission).toBeGreaterThan(0);
    const row = after.items[0];
    expect(row.enrollment.status).toBe('admission');
    expect(row.enrollment.programTitle).toContain('دوره‌ی بعدی');
    expect((await http().get('/coach/companies').query({ q: '[آزمایشی] شرکت درخواست', status: 'admission' }).set('Cookie', coach).expect(200)).body.items.length).toBe(seenBefore + 1);

    const detail = (await http().get(`/coach/companies/${row.id}`).set('Cookie', coach).expect(200)).body;
    expect(detail.application.programTitle).toContain('دوره‌ی بعدی');
    expect(detail.application.answers.whyjoin).toBeTruthy();
    // Score questions are for evaluators and are not part of the company's answers form.
    expect(JSON.stringify(detail.application.form.definition)).not.toContain('"type":"score"');
    expect(detail.documents.map((x: { id: string; source: string }) => [x.id, x.source])).toEqual([[file.id, 'application']]);
    expect(detail.members[0].mobile).toMatch(/^09/);
    expect(detail.activity[0].label).toContain('ارسال شد');
    const dl = await http().get(`/coach/companies/${row.id}/files/${file.id}`).set('Cookie', coach).expect(200);
    expect(dl.headers['content-type']).toBe('application/pdf');

    // Internal notes: shared by coaches, deleted only by their author, never shown to the company.
    const notes = (await http().post(`/coach/companies/${row.id}/notes`).set('Cookie', coach).send({ body: 'پیگیری کارت بازرگانی' }).expect(201)).body;
    expect(notes[0]).toMatchObject({ body: 'پیگیری کارت بازرگانی', mine: true });
    await http().post(`/coach/companies/${row.id}/notes`).set('Cookie', coach).send({ body: '   ' }).expect(400);
    // A coach of another program does not see this company at all.
    await http().get(`/coach/companies/${row.id}`).set('Cookie', other).expect(404);
    await http().get(`/coach/companies/${row.id}/files/${file.id}`).set('Cookie', other).expect(404);
    await http().get('/coach/companies').set('Cookie', cookie).expect(403);
    await http().get(`/coach/companies/${row.id}`).set('Cookie', cookie).expect(403);
    const left = (await http().delete(`/coach/companies/${row.id}/notes/${notes[0].id}`).set('Cookie', coach).expect(200)).body;
    expect(left.find((n: { id: string }) => n.id === notes[0].id)).toBeUndefined();
  });

  it('coach quick notes are personal (P-37)', async () => {
    const coach = await signIn('09000000011');
    const other = await signIn('09000000031');
    const list = (await http().post('/coach/notes').set('Cookie', coach).send({ body: 'تماس با شرکت نمونه' }).expect(201)).body;
    const note = list[0];
    expect(note.body).toBe('تماس با شرکت نمونه');
    await http().put(`/coach/notes/${note.id}`).set('Cookie', other).send({ body: 'x' }).expect(404);
    await http().delete(`/coach/notes/${note.id}`).set('Cookie', other).expect(404);
    expect((await http().get('/coach/dashboard').set('Cookie', other).expect(200)).body.notes.some((n: { id: string }) => n.id === note.id)).toBe(false);
    const edited = (await http().put(`/coach/notes/${note.id}`).set('Cookie', coach).send({ body: 'تماس فردا' }).expect(200)).body;
    expect(edited[0].body).toBe('تماس فردا');
    const dash = (await http().get('/coach/dashboard').set('Cookie', coach).expect(200)).body;
    expect(dash.notes[0].id).toBe(note.id);
    expect(dash.stats.total).toBeGreaterThan(0);
    expect(dash.programs.length).toBeGreaterThan(0);
    await http().delete(`/coach/notes/${note.id}`).set('Cookie', coach).expect(200);
  });

  it('a draft can be discarded; staff and other companies cannot see it', async () => {
    const a = await readyCompany();
    const d = (await http().post('/workspace/company/application').set('Cookie', a.cookie).send({ programId: OPEN_PROGRAM }).expect(201)).body.current;
    const b = await readyCompany();
    await http().put(`/workspace/company/application/${d.id}`).set('Cookie', b.cookie).send({ answers, expectedUpdatedAt: d.updatedAt }).expect(404);
    const coach = await signIn('09000000011');
    await http().get('/workspace/company/application').set('Cookie', coach).expect(403);
    const after = (await http().post(`/workspace/company/application/${d.id}/discard`).set('Cookie', a.cookie).send({ expectedUpdatedAt: d.updatedAt }).expect(201)).body;
    expect(after.current).toBeNull();
    expect(after.openPrograms.some((p: { id: string }) => p.id === OPEN_PROGRAM)).toBe(true);
  });
  async function appliedCompany() {
    const { cookie } = await readyCompany();
    await completeProfile(cookie);
    const d = (await http().post('/workspace/company/application').set('Cookie', cookie).send({ programId: OPEN_PROGRAM }).expect(201)).body.current;
    const saved = (await http().put(`/workspace/company/application/${d.id}`).set('Cookie', cookie).send({ answers, expectedUpdatedAt: d.updatedAt }).expect(200)).body;
    await http().post(`/workspace/company/application/${d.id}/submit`).set('Cookie', cookie).send({ expectedUpdatedAt: saved.updatedAt }).expect(201);
    return { cookie, applicationId: d.id as string };
  }
  type Stage = { kind: string; state: string; evaluation: { id: string; score: number | null; passed: boolean | null; status: string } | null };

  it('coaches evaluate their stages in order; scores stay internal (P-38)', async () => {
    const coach = await signIn('09000000011');
    const other = await signIn('09000000031'); // coach of the main program only
    const { cookie, applicationId } = await appliedCompany();
    const todo = (await http().get('/coach/admission').set('Cookie', coach).expect(200)).body;
    const row = todo.rows.find((r: { applicationId: string }) => r.applicationId === applicationId);
    expect(row).toMatchObject({ current: { kind: 'cv_review', state: 'current' }, actionable: true, doneCount: 1 });
    // P-71: the program's coaches hear that the CV review waits for them; the company does not.
    const coachId = (await http().get('/me').set('Cookie', coach).expect(200)).body.id;
    const asked = await prisma.client.notification.findMany({ where: { refId: applicationId, type: 'evaluation.requested' } });
    expect(asked.map((n) => n.userId)).toContain(coachId);
    expect(asked.every((n) => n.audience === 'staff')).toBe(true);
    await http().get('/coach/admission').set('Cookie', cookie).expect(403);
    await http().post(`/coach/admission/applications/${applicationId}/evaluations`).set('Cookie', other).send({ stage: 'cv_review' }).expect(404);
    // Only the current stage can be evaluated.
    await http().post(`/coach/admission/applications/${applicationId}/evaluations`).set('Cookie', coach).send({ stage: 'initial_interview' }).expect(400);
    const { id } = (await http().post(`/coach/admission/applications/${applicationId}/evaluations`).set('Cookie', coach).send({ stage: 'cv_review' }).expect(201)).body;
    expect((await http().post(`/coach/admission/applications/${applicationId}/evaluations`).set('Cookie', coach).send({ stage: 'cv_review' }).expect(201)).body.id).toBe(id);
    const ev = (await http().get(`/coach/admission/evaluations/${id}`).set('Cookie', coach).expect(200)).body;
    expect(ev).toMatchObject({ editable: true, status: 'draft', stage: 'cv_review' });
    expect(ev.application.answers.whyjoin).toBeTruthy();
    await http().get(`/coach/admission/evaluations/${id}`).set('Cookie', other).expect(404);
    // Incomplete: criteria and the comment are required.
    const bad = await http().post(`/coach/admission/evaluations/${id}/submit`).set('Cookie', coach).send({ expectedUpdatedAt: ev.updatedAt }).expect(400);
    expect(Object.keys(bad.body.fields)).toEqual(expect.arrayContaining(['cvexp', 'comment']));
    const saved = (await http().put(`/coach/admission/evaluations/${id}`).set('Cookie', coach).send({ answers: { cvexp: 5, cvexport: 4, cvdocs: 3, ghost: 1 }, comment: 'تیم باتجربه و محصول آماده.', expectedUpdatedAt: ev.updatedAt }).expect(200)).body;
    await http().put(`/coach/admission/evaluations/${id}`).set('Cookie', coach).send({ answers: {}, comment: '', expectedUpdatedAt: ev.updatedAt }).expect(409);
    const done = (await http().post(`/coach/admission/evaluations/${id}/submit`).set('Cookie', coach).send({ expectedUpdatedAt: saved.updatedAt }).expect(201)).body;
    expect(done).toMatchObject({ status: 'submitted', score: 4.2, passScore: 3, passed: true, editable: false });
    expect(done.answers.ghost).toBeUndefined();
    // Frozen.
    await http().put(`/coach/admission/evaluations/${id}`).set('Cookie', coach).send({ answers: {}, comment: 'x', expectedUpdatedAt: saved.updatedAt }).expect(409);

    const company = (await http().get(`/coach/companies/${done.company.id}`).set('Cookie', coach).expect(200)).body;
    const stages: Stage[] = company.admission.stages;
    expect(stages.map((s) => s.state)).toEqual(['done', 'done', 'current', 'upcoming', 'upcoming', 'upcoming']);
    expect(stages[1]!.evaluation).toMatchObject({ score: 4.2, passed: true });
    expect(company.activity[0].label).toContain('ارزیابی');
    // The company sees where it is, never a score or a cut-off.
    const page = (await http().get('/workspace/company/application').set('Cookie', cookie).expect(200)).body;
    expect(page.current.stages.map((s: { state: string }) => s.state)).toEqual(['done', 'done', 'current', 'upcoming', 'upcoming', 'upcoming']);
    const leaked = JSON.stringify(page) + JSON.stringify((await http().get('/workspace/company/dashboard').set('Cookie', cookie).expect(200)).body);
    expect(leaked).not.toMatch(/score|passed|تیم باتجربه/);
    const audit = await prisma.client.auditLog.findFirst({ where: { entityId: applicationId, action: 'evaluation.submitted' } });
    expect(audit?.actorId).toBeTruthy();
  });

  it('a score under the cut-off holds the application for the admin; the company still sees it in review (P-38)', async () => {
    const coach = await signIn('09000000011');
    const { cookie, applicationId } = await appliedCompany();
    const { id } = (await http().post(`/coach/admission/applications/${applicationId}/evaluations`).set('Cookie', coach).send({ stage: 'cv_review' }).expect(201)).body;
    const ev = (await http().get(`/coach/admission/evaluations/${id}`).set('Cookie', coach).expect(200)).body;
    const saved = (await http().put(`/coach/admission/evaluations/${id}`).set('Cookie', coach).send({ answers: { cvexp: 1, cvexport: 2, cvdocs: 3 }, comment: 'مدارک و تجربه کافی نیست.', expectedUpdatedAt: ev.updatedAt }).expect(200)).body;
    const done = (await http().post(`/coach/admission/evaluations/${id}/submit`).set('Cookie', coach).send({ expectedUpdatedAt: saved.updatedAt }).expect(201)).body;
    expect(done).toMatchObject({ score: 1.8, passed: false });
    const held = (await http().get('/coach/admission').query({ filter: 'held' }).set('Cookie', coach).expect(200)).body;
    expect(held.rows.find((r: { applicationId: string }) => r.applicationId === applicationId).current.state).toBe('held');
    await http().post(`/coach/admission/applications/${applicationId}/evaluations`).set('Cookie', coach).send({ stage: 'initial_interview' }).expect(400);
    const page = (await http().get('/workspace/company/application').set('Cookie', cookie).expect(200)).body;
    expect(page.current.stages.map((s: { state: string }) => s.state)).toEqual(['done', 'current', 'upcoming', 'upcoming', 'upcoming', 'upcoming']);
  });

  it('a draft evaluation can be discarded and is private to its author (P-38)', async () => {
    const coach = await signIn('09000000011');
    const { applicationId } = await appliedCompany();
    const { id } = (await http().post(`/coach/admission/applications/${applicationId}/evaluations`).set('Cookie', coach).send({ stage: 'cv_review' }).expect(201)).body;
    const ev = (await http().get(`/coach/admission/evaluations/${id}`).set('Cookie', coach).expect(200)).body;
    const mine = (await http().get('/coach/admission').query({ filter: 'all' }).set('Cookie', coach).expect(200)).body;
    expect(mine.myDrafts.some((d: { id: string }) => d.id === id)).toBe(true);
    await http().post(`/coach/admission/evaluations/${id}/discard`).set('Cookie', coach).send({ expectedUpdatedAt: ev.updatedAt }).expect(201);
    await http().get(`/coach/admission/evaluations/${id}`).set('Cookie', coach).expect(404);
  });

  /** Starts, fills and submits one evaluation through a workspace's routes. */
  async function evaluate(cookie: string, base: string, applicationId: string, stage: string, answers: Record<string, unknown>, comment: string) {
    const start = base === '/coach/admission' ? `${base}/applications/${applicationId}/evaluations` : `${base}/applications/${applicationId}`;
    const evPath = base === '/coach/admission' ? `${base}/evaluations` : base;
    const { id } = (await http().post(start).set('Cookie', cookie).send({ stage }).expect(201)).body;
    const ev = (await http().get(`${evPath}/${id}`).set('Cookie', cookie).expect(200)).body;
    const saved = (await http().put(`${evPath}/${id}`).set('Cookie', cookie).send({ answers, comment, expectedUpdatedAt: ev.updatedAt }).expect(200)).body;
    return { id: id as string, done: (await http().post(`${evPath}/${id}/submit`).set('Cookie', cookie).send({ expectedUpdatedAt: saved.updatedAt }).expect(201)).body };
  }
  async function pastCoaches(applicationId: string) {
    const coach = await signIn('09000000011');
    await evaluate(coach, '/coach/admission', applicationId, 'cv_review', { cvexp: 4, cvexport: 4, cvdocs: 4 }, 'رزومه‌ی تیم کامل است.');
    await evaluate(coach, '/coach/admission', applicationId, 'initial_interview', { ivteam: 4, ivplan: 4 }, 'مصاحبه‌ی خوبی بود.');
    return coach;
  }

  it('mentors and evaluators see only the stages of their role, in order (P-39)', async () => {
    const mentor = await signIn('09000000012');
    const evaluator = await signIn('09000000013');
    const coachMentor = await signIn('09000000031'); // mentor of the main program only
    const { cookie, applicationId } = await appliedCompany();
    const has = (page: { rows: { applicationId: string }[] }) => page.rows.some((r) => r.applicationId === applicationId);
    // Before its stage comes, the application is not theirs.
    expect(has((await http().get('/mentor/evaluations').set('Cookie', evaluator).expect(200)).body)).toBe(false);
    await http().post(`/mentor/evaluations/applications/${applicationId}`).set('Cookie', evaluator).send({ stage: 'language' }).expect(404);
    const coach = await pastCoaches(applicationId);

    // Language is the evaluator's; the mentor still does not see it.
    const evQueue = (await http().get('/mentor/evaluations').set('Cookie', evaluator).expect(200)).body;
    expect(evQueue.rows.find((r: { applicationId: string }) => r.applicationId === applicationId)).toMatchObject({ status: 'new', role: 'evaluator', stage: { kind: 'language' }, formMissing: false });
    expect(has((await http().get('/mentor/evaluations').set('Cookie', mentor).expect(200)).body)).toBe(false);
    await http().post(`/mentor/evaluations/applications/${applicationId}`).set('Cookie', mentor).send({ stage: 'language' }).expect(404);
    await http().get('/mentor/evaluations').set('Cookie', cookie).expect(403);
    await http().get('/mentor/evaluations').set('Cookie', coach).expect(403);
    const lang = await evaluate(evaluator, '/mentor/evaluations', applicationId, 'language', { lgspeak: 5, lgwrite: 2 }, 'مکالمه‌ی روان، مکاتبه ضعیف.');
    expect(lang.done).toMatchObject({ status: 'submitted', score: 4, passScore: 3, passed: true, editable: false });
    expect(lang.done.earlier.map((e: { stage: string }) => e.stage)).toEqual(['cv_review', 'initial_interview']);
    const evDone = (await http().get('/mentor/evaluations').query({ filter: 'done' }).set('Cookie', evaluator).expect(200)).body;
    expect(evDone.rows.find((r: { applicationId: string }) => r.applicationId === applicationId)).toMatchObject({ status: 'submitted', score: 4, passed: true });

    // Business knowledge is the mentor's, in the program they staff.
    const mQueue = (await http().get('/mentor/evaluations').set('Cookie', mentor).expect(200)).body;
    expect(mQueue.rows.find((r: { applicationId: string }) => r.applicationId === applicationId)).toMatchObject({ status: 'new', role: 'mentor', stage: { kind: 'business_knowledge' } });
    expect(has((await http().get('/mentor/evaluations').set('Cookie', coachMentor).expect(200)).body)).toBe(false);
    await http().post(`/mentor/evaluations/applications/${applicationId}`).set('Cookie', coachMentor).send({ stage: 'business_knowledge' }).expect(404);
    const { id } = (await http().post(`/mentor/evaluations/applications/${applicationId}`).set('Cookie', mentor).send({ stage: 'business_knowledge' }).expect(201)).body;
    // Someone else's evaluation does not open here, not even the evaluator's own submitted one for the mentor.
    await http().get(`/mentor/evaluations/${lang.id}`).set('Cookie', mentor).expect(404);
    await http().get(`/mentor/evaluations/${id}`).set('Cookie', evaluator).expect(404);
    const dash = (await http().get('/mentor/dashboard').set('Cookie', mentor).expect(200)).body;
    expect(dash.pending.find((r: { applicationId: string }) => r.applicationId === applicationId)).toMatchObject({ status: 'draft', evaluationId: id });
    expect(dash.programs.some((p: { roles: string[] }) => p.roles.includes('mentor'))).toBe(true);
    const ev = (await http().get(`/mentor/evaluations/${id}`).set('Cookie', mentor).expect(200)).body;
    const saved = (await http().put(`/mentor/evaluations/${id}`).set('Cookie', mentor).send({ answers: { bkmarket: 4, bkmodel: 3, bkrules: 5 }, comment: 'بازار هدف را خوب می‌شناسند.', expectedUpdatedAt: ev.updatedAt }).expect(200)).body;
    const done = (await http().post(`/mentor/evaluations/${id}/submit`).set('Cookie', mentor).send({ expectedUpdatedAt: saved.updatedAt }).expect(201)).body;
    expect(done).toMatchObject({ status: 'submitted', score: 3.8, passed: true });

    // Coaches see the results read-only (§3.3 C); the company sees only where it is.
    const company = (await http().get(`/coach/companies/${done.company.id}`).set('Cookie', coach).expect(200)).body;
    const stages: Stage[] = company.admission.stages;
    expect(stages.map((s) => s.state)).toEqual(['done', 'done', 'done', 'done', 'done', 'current']);
    expect(stages[3]!.evaluation).toMatchObject({ score: 4, passed: true });
    expect(stages[4]!.evaluation).toMatchObject({ score: 3.8, passed: true });
    const page = JSON.stringify((await http().get('/workspace/company/application').set('Cookie', cookie).expect(200)).body);
    expect(page).not.toMatch(/score|passed|بازار هدف را خوب/);
  });

  it('application files open only for the evaluator of the stage (P-39)', async () => {
    const mentor = await signIn('09000000012');
    const evaluator = await signIn('09000000013');
    const { applicationId } = await appliedCompany();
    await pastCoaches(applicationId);
    const ghost = '00000000-0000-4000-8000-0000000000ff';
    await http().get(`/mentor/evaluations/applications/${applicationId}/files/${ghost}`).set('Cookie', evaluator).expect(404);
    await http().get(`/mentor/evaluations/applications/${applicationId}/files/${ghost}`).set('Cookie', mentor).expect(404);
    const { id } = (await http().post(`/mentor/evaluations/applications/${applicationId}`).set('Cookie', evaluator).send({ stage: 'language' }).expect(201)).body;
    const ev = (await http().get(`/mentor/evaluations/${id}`).set('Cookie', evaluator).expect(200)).body;
    expect(ev.application.answers.whyjoin).toBeTruthy();
    // A draft can be discarded; then the stage is free again.
    await http().post(`/mentor/evaluations/${id}/discard`).set('Cookie', evaluator).send({ expectedUpdatedAt: ev.updatedAt }).expect(201);
    await http().get(`/mentor/evaluations/${id}`).set('Cookie', evaluator).expect(404);
    const row = (await http().get('/mentor/evaluations').set('Cookie', evaluator).expect(200)).body.rows.find((r: { applicationId: string }) => r.applicationId === applicationId);
    expect(row).toMatchObject({ status: 'new', evaluationId: null });
  });

  async function atCouncil() {
    const applied = await appliedCompany();
    const coach = await pastCoaches(applied.applicationId);
    await evaluate(await signIn('09000000013'), '/mentor/evaluations', applied.applicationId, 'language', { lgspeak: 4, lgwrite: 4 }, 'زبان تجاری خوب است.');
    await evaluate(await signIn('09000000012'), '/mentor/evaluations', applied.applicationId, 'business_knowledge', { bkmarket: 4, bkmodel: 4, bkrules: 4 }, 'دانش کسب‌وکار کافی است.');
    return { ...applied, coach };
  }
  async function councilEvaluate(cookie: string, applicationId: string, answers: Record<string, number>, comment: string) {
    const { id } = (await http().post(`/council/admission/applications/${applicationId}/evaluation`).set('Cookie', cookie).expect(201)).body;
    const ev = (await http().get(`/council/admission/evaluations/${id}`).set('Cookie', cookie).expect(200)).body;
    const saved = (await http().put(`/council/admission/evaluations/${id}`).set('Cookie', cookie).send({ answers, comment, expectedUpdatedAt: ev.updatedAt }).expect(200)).body;
    return { id: id as string, ev, done: (await http().post(`/council/admission/evaluations/${id}/submit`).set('Cookie', cookie).send({ expectedUpdatedAt: saved.updatedAt }).expect(201)).body };
  }

  it('council members evaluate independently; the averaged score decides the outcome (P-40)', async () => {
    const first = await signIn('09000000014');
    const second = await signIn('09000000015');
    const applied = await appliedCompany();
    // Not at the council stage yet: not listed, not reachable.
    const early = (await http().get('/council/admission').query({ filter: 'todo' }).set('Cookie', first).expect(200)).body;
    expect(early.rows.some((r: { applicationId: string }) => r.applicationId === applied.applicationId)).toBe(false);
    await http().get(`/council/admission/applications/${applied.applicationId}`).set('Cookie', first).expect(404);
    await http().post(`/council/admission/applications/${applied.applicationId}/evaluation`).set('Cookie', first).expect(404);

    const { cookie, applicationId, coach } = await atCouncil().then(async (x) => x);
    const todo = (await http().get('/council/admission').set('Cookie', first).expect(200)).body;
    expect(todo.rows.find((r: { applicationId: string }) => r.applicationId === applicationId)).toMatchObject({ you: 'not_started', submitted: 0, members: 2, formReady: true, result: null });
    const file = (await http().get(`/council/admission/applications/${applicationId}`).set('Cookie', first).expect(200)).body;
    expect(file).toMatchObject({ open: true, canStart: true, myEvaluationId: null, thresholds: { accept: 4, conditional: 3 }, result: null });
    expect(file.earlier.map((e: { stage: string }) => e.stage)).toEqual(['cv_review', 'initial_interview', 'language', 'business_knowledge']);
    expect(file.earlier[2].comment).toBe('زبان تجاری خوب است.');
    expect(file.profile).toBeTruthy();
    await http().get('/council/admission').set('Cookie', cookie).expect(403);
    await http().get('/council/admission').set('Cookie', coach).expect(403);

    const one = await councilEvaluate(first, applicationId, { ccteam: 5, ccproduct: 4, ccmarket: 4, ccfit: 3 }, 'تیم قوی و محصول آماده است.');
    expect(one.done).toMatchObject({ status: 'submitted', score: 4.17, editable: false, stage: 'council' });
    // Independence: the other member cannot open it, and nobody sees scores before the result.
    await http().get(`/council/admission/evaluations/${one.id}`).set('Cookie', second).expect(404);
    const waiting = (await http().get(`/council/admission/applications/${applicationId}`).set('Cookie', second).expect(200)).body;
    expect(waiting.result).toBeNull();
    expect(waiting.members.every((m: { score: number | null }) => m.score === null)).toBe(true);
    expect(waiting.members.find((m: { you: boolean }) => !m.you).state).toBe('submitted');
    const firstQueue = (await http().get('/council/admission').query({ filter: 'waiting' }).set('Cookie', first).expect(200)).body;
    expect(firstQueue.rows.some((r: { applicationId: string }) => r.applicationId === applicationId)).toBe(true);
    // Incomplete submissions are refused.
    const { id: twoId } = (await http().post(`/council/admission/applications/${applicationId}/evaluation`).set('Cookie', second).expect(201)).body;
    const draft = (await http().get(`/council/admission/evaluations/${twoId}`).set('Cookie', second).expect(200)).body;
    await http().post(`/council/admission/evaluations/${twoId}/submit`).set('Cookie', second).send({ expectedUpdatedAt: draft.updatedAt }).expect(400);
    const two = await councilEvaluate(second, applicationId, { ccteam: 4, ccproduct: 3, ccmarket: 3, ccfit: 3 }, 'بازار هدف هنوز روشن نیست.');
    expect(two.id).toBe(twoId);

    const decided = (await http().get(`/council/admission/applications/${applicationId}`).set('Cookie', first).expect(200)).body;
    expect(decided.result).toMatchObject({ score: 3.75, outcome: 'conditional', acceptScore: 4, conditionalScore: 3, memberCount: 2 });
    expect(decided.result.criteria.map((c: { average: number }) => c.average)).toEqual([4.5, 3.5, 3.5, 3]);
    expect(decided.members.map((m: { score: number }) => m.score).sort()).toEqual([3.33, 4.17]);
    expect(decided.open).toBe(false);
    await http().put(`/council/admission/evaluations/${one.id}`).set('Cookie', first).send({ answers: {}, comment: 'x', expectedUpdatedAt: one.done.updatedAt }).expect(400);
    const list = (await http().get('/council/admission').query({ filter: 'decided' }).set('Cookie', first).expect(200)).body;
    expect(list.rows.find((r: { applicationId: string }) => r.applicationId === applicationId).result).toEqual({ score: 3.75, outcome: 'conditional' });
    const audit = await prisma.client.auditLog.findFirst({ where: { entityId: applicationId, action: 'council.result_computed' } });
    expect(audit).toBeTruthy();

    // The coach sees the result; the company still only sees that the council stage is under way.
    const companyId = decided.company.id;
    const overview = (await http().get(`/coach/companies/${companyId}`).set('Cookie', coach).expect(200)).body;
    expect(overview.admission.stages.at(-1)).toMatchObject({ kind: 'council', state: 'done', council: { submitted: 2, members: 2, result: { score: 3.75, outcome: 'conditional' } } });
    const page = (await http().get('/workspace/company/application').set('Cookie', cookie).expect(200)).body;
    expect(page.current.stages.at(-1).state).toBe('current');
    expect(JSON.stringify(page)).not.toMatch(/score|outcome|conditional|بازار هدف هنوز/);
  });

  describe('roadmaps (P-42)', () => {
    const phases = [
      { title: 'شناخت بازار هدف', description: 'تحلیل بازار و رقبا.', objectives: ['بازار هدف اول انتخاب شود', 'قیمت‌گذاری صادراتی تعیین شود'], deliverables: ['گزارش تحلیل بازار'], milestones: [{ title: 'ارائه‌ی گزارش بازار', dueOn: '2020-01-10' }], startsOn: '', endsOn: '' },
      { title: 'آماده‌سازی ورود', objectives: ['نماینده‌ی محلی پیدا شود'], milestones: [{ title: 'قرارداد نماینده', dueOn: null }] },
    ];

    it('the admin defines the template; an accepted company gets its own copy that coaches adjust with history', async () => {
      const admin = await signIn('09000000021');
      const coach = await signIn('09000000011');
      const t = (await http().get(`/admin/programs/${OPEN_PROGRAM}/roadmap`).set('Cookie', admin).expect(200)).body;
      expect(t).toMatchObject({ editable: true });
      await http().put(`/admin/programs/${OPEN_PROGRAM}/roadmap`).set('Cookie', coach).send({ phases, version: t.version }).expect(403);
      const saved = (await http().put(`/admin/programs/${OPEN_PROGRAM}/roadmap`).set('Cookie', admin).send({ phases, version: t.version }).expect(200)).body;
      expect(saved.phases).toHaveLength(2);
      expect(saved.phases[1]).toMatchObject({ description: '', deliverables: [], startsOn: null });
      await http().put(`/admin/programs/${OPEN_PROGRAM}/roadmap`).set('Cookie', admin).send({ phases, version: t.version }).expect(409);

      // An applicant sees only the general path.
      const applicant = await appliedCompany();
      const preview = (await http().get('/workspace/company/program').set('Cookie', applicant.cookie).expect(200)).body;
      expect(preview).toMatchObject({ state: 'preview', roadmap: null, preview: { phases: [{ title: 'شناخت بازار هدف' }, { title: 'آماده‌سازی ورود' }] } });
      expect(JSON.stringify(preview)).not.toMatch(/ارائه‌ی گزارش بازار/);
      const applicantId = (await http().get('/workspace/company/dashboard').set('Cookie', applicant.cookie).expect(200)).body.company.id;
      await http().get(`/coach/monitoring/${applicantId}`).set('Cookie', coach).expect(404);

      // Accept a company.
      const { cookie, applicationId } = await atCouncil();
      await councilEvaluate(await signIn('09000000014'), applicationId, { ccteam: 5, ccproduct: 5, ccmarket: 4, ccfit: 4 }, 'تیم و محصول آماده‌ی ورود به بازار است.');
      await councilEvaluate(await signIn('09000000015'), applicationId, { ccteam: 4, ccproduct: 5, ccmarket: 4, ccfit: 5 }, 'هر دو آماده‌اند.');
      await http().post(`/admin/programs/${OPEN_PROGRAM}/applicants/${applicationId}/announce`).set('Cookie', admin).send({ message: 'با سپاس از شرکت شما؛ نتیجه‌ی پذیرش [آزمایشی] اعلام می‌شود.' }).expect(200);
      const companyId = (await http().get('/workspace/company/dashboard').set('Cookie', cookie).expect(200)).body.company.id;

      const mine = (await http().get('/workspace/company/program').set('Cookie', cookie).expect(200)).body;
      expect(mine).toMatchObject({ state: 'active', roadmap: { progress: { objectives: { done: 0, total: 3 }, milestones: { done: 0, total: 2, overdue: 1 } } } });
      expect(mine.roadmap.phases.map((p: { state: string }) => p.state)).toEqual(['current', 'upcoming']);

      const list = (await http().get('/coach/monitoring').set('Cookie', coach).expect(200)).body;
      expect(list.rows.find((r: { companyId: string }) => r.companyId === companyId)).toMatchObject({ currentPhase: 'شناخت بازار هدف' });
      let v = (await http().get(`/coach/monitoring/${companyId}`).set('Cookie', coach).expect(200)).body;
      expect(v).toMatchObject({ editable: true, templatePhases: 2 });
      expect(v.changes[0].summary).toMatch(/از الگوی برنامه/);
      const edit = (version: string, change: object) => http().post(`/coach/monitoring/${companyId}/roadmap`).set('Cookie', coach).send({ version, change });
      const m = v.roadmap.phases[0].milestones[0];
      // Moving a deadline needs a reason.
      const noReason = (await edit(v.roadmap.updatedAt, { op: 'milestone.update', milestoneId: m.id, title: m.title, dueOn: '2027-06-01' }).expect(400)).body;
      expect(noReason.fields.reason).toBeTruthy();
      v = (await edit(v.roadmap.updatedAt, { op: 'milestone.update', milestoneId: m.id, title: m.title, dueOn: '2027-06-01', reason: 'داده‌های گمرک دیر رسید.' }).expect(200)).body;
      const stale = v.roadmap.updatedAt;
      v = (await edit(v.roadmap.updatedAt, { op: 'objective.add', phaseId: v.roadmap.phases[0].id, title: 'دو مشتری بالقوه شناسایی شوند', outcome: 'فهرست تماس' }).expect(200)).body;
      await edit(stale, { op: 'phase.current', phaseId: v.roadmap.phases[1].id }).expect(409);
      v = (await edit(v.roadmap.updatedAt, { op: 'objective.achieved', objectiveId: v.roadmap.phases[0].objectives[0].id, achieved: true }).expect(200)).body;
      await edit(v.roadmap.updatedAt, { op: 'objective.remove', objectiveId: v.roadmap.phases[0].objectives[1].id, reason: '' }).expect(400);
      v = (await edit(v.roadmap.updatedAt, { op: 'phase.current', phaseId: v.roadmap.phases[1].id }).expect(200)).body;
      expect(v.roadmap.phases.map((p: { state: string }) => p.state)).toEqual(['done', 'current']);
      expect(v.roadmap.progress).toMatchObject({ objectives: { done: 1, total: 4 }, milestones: { overdue: 0 } });
      expect(v.changes.map((c: { summary: string }) => c.summary).slice(0, 4)).toEqual(['فاز فعلی «آماده‌سازی ورود» شد', 'هدف «بازار هدف اول انتخاب شود» محقق شد', 'هدف «دو مشتری بالقوه شناسایی شوند» به فاز «شناخت بازار هدف» اضافه شد', 'مهلت «ارائه‌ی گزارش بازار» تغییر کرد']);
      expect(v.changes[3]).toMatchObject({ reason: 'داده‌های گمرک دیر رسید.', by: { fullName: expect.any(String) } });

      // The company sees the result, never the history or reasons.
      const after = (await http().get('/workspace/company/program').set('Cookie', cookie).expect(200)).body;
      expect(after.roadmap.phases[1].state).toBe('current');
      expect(JSON.stringify(after)).not.toMatch(/گمرک/);
      // A coach of another program, or a company, cannot edit.
      await http().post(`/coach/monitoring/${companyId}/roadmap`).set('Cookie', cookie).send({ version: v.roadmap.updatedAt, change: { op: 'phase.current', phaseId: v.roadmap.phases[0].id } }).expect(403);
    });
  });

  describe('tasks (P-43)', () => {
    const msg = 'با سپاس از شرکت شما؛ نتیجه‌ی پذیرش [آزمایشی] اعلام می‌شود.';
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
    async function accepted() {
      const admin = await signIn('09000000021');
      const { cookie, applicationId } = await atCouncil();
      await councilEvaluate(await signIn('09000000014'), applicationId, { ccteam: 5, ccproduct: 5, ccmarket: 4, ccfit: 4 }, 'تیم و محصول آماده‌ی ورود به بازار است.');
      await councilEvaluate(await signIn('09000000015'), applicationId, { ccteam: 4, ccproduct: 5, ccmarket: 4, ccfit: 5 }, 'هر دو آماده‌اند.');
      await http().post(`/admin/programs/${OPEN_PROGRAM}/applicants/${applicationId}/announce`).set('Cookie', admin).send({ message: msg }).expect(200);
      const dash = (await http().get('/workspace/company/dashboard').set('Cookie', cookie).expect(200)).body;
      // P-69: the result is announced in a notification that never carries the outcome or the score.
      const note = await prisma.client.notification.findFirstOrThrow({ where: { refId: applicationId, type: 'admission.announced' } });
      expect(note.body).not.toMatch(/پذیرفته|رد|امتیاز/);
      return { cookie, companyId: dash.company.id as string };
    }

    it('the admin keeps program tasks; a coach assigns one, reviews, asks for a revision and accepts', async () => {
      const admin = await signIn('09000000021');
      const coach = await signIn('09000000011');
      const base = `/admin/programs/${OPEN_PROGRAM}/tasks`;
      const t = (await http().get(base).set('Cookie', admin).expect(200)).body;
      expect(t).toMatchObject({ editable: true });
      const list = [
        { title: 'تحلیل بازار هدف', description: 'بازار هدف اول را با داده‌ی گمرک تحلیل کنید.', deliverables: ['گزارش تحلیل بازار', ''], priority: 'high' },
        { title: 'کاتالوگ صادراتی', description: 'کاتالوگ انگلیسی محصولات.' },
      ];
      await http().put(base).set('Cookie', coach).send({ tasks: list, version: t.version }).expect(403);
      let saved = (await http().put(base).set('Cookie', admin).send({ tasks: list, version: t.version }).expect(200)).body;
      expect(saved.tasks).toMatchObject([{ title: 'تحلیل بازار هدف', deliverables: ['گزارش تحلیل بازار'], priority: 'high', assigned: 0 }, { priority: 'normal' }]);
      await http().put(base).set('Cookie', admin).send({ tasks: list, version: t.version }).expect(409);

      // Applicants see their admission work, not acceleration tasks.
      const applicant = await appliedCompany();
      await http().post(`/coach/admission/applications/${applicant.applicationId}/requests`).set('Cookie', coach).send({ body: 'لطفاً گواهی ثبت شرکت را بارگذاری کنید.' }).expect(201);
      const adm = (await http().get('/workspace/company/tasks').set('Cookie', applicant.cookie).expect(200)).body;
      expect(adm).toMatchObject({ state: 'admission', tasks: [], admission: [{ kind: 'request', open: true, href: '/workspace/company/application#requests' }] });
      const applicantId = (await http().get('/workspace/company/dashboard').set('Cookie', applicant.cookie).expect(200)).body.company.id;
      await http().post(`/coach/monitoring/${applicantId}/tasks`).set('Cookie', coach).send({ title: 'وظیفه', description: 'برای متقاضی نباید ساخته شود.' }).expect(404);

      const { cookie, companyId } = await accepted();
      const team = (await http().get('/workspace/company/team').set('Cookie', cookie).expect(200)).body;
      const memberId = team.members[0].userId;
      const tasksUrl = `/coach/monitoring/${companyId}/tasks`;
      const staff = (await http().get(tasksUrl).set('Cookie', coach).expect(200)).body;
      expect(staff).toMatchObject({ editable: true, tasks: [], programTasks: [{ title: 'تحلیل بازار هدف' }, { title: 'کاتالوگ صادراتی' }] });
      const resource = (await http().post(`${tasksUrl}/files`).query({ name: 'راهنما.pdf' }).set('Cookie', coach).set('Content-Type', 'application/octet-stream').send(pdf).expect(201)).body;
      await http().post(tasksUrl).set('Cookie', coach).send({ title: 'کوتاه', description: 'کم' }).expect(400);
      await http().post(tasksUrl).set('Cookie', coach).send({ title: 'تحلیل بازار', description: 'بازار هدف را تحلیل کنید.', assigneeId: '00000000-0000-4000-8000-000000000000' }).expect(400);
      let task = (await http().post(tasksUrl).set('Cookie', coach).send({ programTaskId: saved.tasks[0].id, title: 'تحلیل بازار هدف', description: 'بازار هدف اول را با داده‌ی گمرک تحلیل کنید.', deliverables: ['گزارش تحلیل بازار'], priority: 'high', dueOn: '2020-02-01', assigneeId: memberId, fileIds: [resource.id] }).expect(201)).body;
      expect(task).toMatchObject({ source: 'program', status: 'open', overdue: true, resources: [{ id: resource.id }], changes: [{ summary: 'وظیفه‌ی «تحلیل بازار هدف» محول شد' }] });
      // P-69: every company member hears of the new task; the coach who assigned it does not.
      expect(await prisma.client.notification.findMany({ where: { refId: task.id, type: 'task.assigned' }, select: { userId: true, audience: true, body: true } })).toEqual([{ userId: memberId, audience: 'company', body: 'وظیفه‌ی «تحلیل بازار هدف» برای شرکت شما ثبت شد.' }]);
      const own = (await http().post(tasksUrl).set('Cookie', coach).send({ title: 'معرفی به نماینده', description: 'با نماینده‌ی محلی جلسه بگذارید و نتیجه را بنویسید.' }).expect(201)).body;
      expect(own).toMatchObject({ source: 'coach', assignee: null, dueOn: null });

      // Moving a deadline needs a reason; stale edits are refused.
      const fields = { title: task.title, description: task.description, deliverables: task.deliverables, priority: task.priority, assigneeId: memberId, fileIds: [resource.id] };
      await http().put(`${tasksUrl}/${task.id}`).set('Cookie', coach).send({ ...fields, dueOn: '2027-01-01', previousDueOn: '2020-02-01', version: task.updatedAt }).expect(400);
      const moved = (await http().put(`${tasksUrl}/${task.id}`).set('Cookie', coach).send({ ...fields, dueOn: '2027-01-01', previousDueOn: '2020-02-01', reason: 'داده‌ی گمرک دیر رسید.', version: task.updatedAt }).expect(200)).body;
      expect(moved.overdue).toBe(false);
      expect(moved.changes[0]).toMatchObject({ summary: 'ویرایش: مهلت', reason: 'داده‌ی گمرک دیر رسید.' });
      await http().put(`${tasksUrl}/${task.id}`).set('Cookie', coach).send({ ...fields, priority: 'low', dueOn: '2027-01-01', previousDueOn: '2027-01-01', version: task.updatedAt }).expect(409);

      // The company sees its tasks, sends work; a second send waits for the review.
      const mine = (await http().get('/workspace/company/tasks').set('Cookie', cookie).expect(200)).body;
      expect(mine).toMatchObject({ state: 'active', counts: { open: 2 } });
      const detail = (await http().get(`/workspace/company/tasks/${task.id}`).set('Cookie', cookie).expect(200)).body;
      expect(detail).toMatchObject({ canSubmit: true, resources: [{ name: 'راهنما.pdf' }], assignee: { id: memberId } });
      expect(detail).not.toHaveProperty('changes');
      expect(JSON.stringify(detail)).not.toMatch(/دیر رسید/);
      await http().get(`/workspace/company/files/${resource.id}`).set('Cookie', cookie).expect(200);
      const work = (await http().post(`/workspace/company/tasks/${task.id}/files`).query({ name: 'گزارش.pdf' }).set('Cookie', cookie).set('Content-Type', 'application/octet-stream').send(pdf).expect(201)).body;
      await http().post(`/workspace/company/tasks/${task.id}/submit`).set('Cookie', cookie).send({ note: 'کوتاه' }).expect(400);
      const sent = (await http().post(`/workspace/company/tasks/${task.id}/submit`).set('Cookie', cookie).send({ note: 'گزارش تحلیل بازار امارات پیوست شد.', fileIds: [work.id] }).expect(200)).body;
      expect(sent).toMatchObject({ status: 'submitted', canSubmit: false, submissionsList: [{ number: 1, files: [{ id: work.id }], review: null }] });
      await http().post(`/workspace/company/tasks/${task.id}/submit`).set('Cookie', cookie).send({ note: 'دوباره می‌فرستیم برای اطمینان.' }).expect(409);
      const other = await accepted();
      await http().get(`/workspace/company/tasks/${task.id}`).set('Cookie', other.cookie).expect(404);

      // The coach sees it waiting, asks for a revision, then accepts.
      const mon = (await http().get('/coach/monitoring').set('Cookie', coach).expect(200)).body;
      expect(mon.rows.find((r: { companyId: string }) => r.companyId === companyId)).toMatchObject({ awaitingReview: 1 });
      expect(mon.awaitingReview.some((r: { id: string }) => r.id === task.id)).toBe(true);
      expect((await http().get('/coach/dashboard').set('Cookie', coach).expect(200)).body.reviewCount).toBeGreaterThan(0);
      await http().get(`${tasksUrl}/${task.id}/files/${work.id}`).set('Cookie', coach).expect(200);
      const sub = sent.submissionsList[0].id;
      await http().post(`${tasksUrl}/${task.id}/complete`).set('Cookie', coach).send({ reason: 'بدون بررسی بسته شود.' }).expect(409);
      await http().post(`${tasksUrl}/${task.id}/review`).set('Cookie', coach).send({ submissionId: sub, verdict: 'revision' }).expect(400);
      task = (await http().post(`${tasksUrl}/${task.id}/review`).set('Cookie', coach).send({ submissionId: sub, verdict: 'revision', feedback: 'سهم بازار رقبا را هم اضافه کنید.' }).expect(200)).body;
      expect(task.status).toBe('revision');
      const back = (await http().get(`/workspace/company/tasks/${task.id}`).set('Cookie', cookie).expect(200)).body;
      expect(back).toMatchObject({ status: 'revision', canSubmit: true, submissionsList: [{ review: { verdict: 'revision', feedback: 'سهم بازار رقبا را هم اضافه کنید.' } }] });
      const again = (await http().post(`/workspace/company/tasks/${task.id}/submit`).set('Cookie', cookie).send({ note: 'سهم بازار رقبا اضافه شد.', fileIds: [work.id] }).expect(200)).body;
      expect(again.submissionsList.map((s: { number: number }) => s.number)).toEqual([2, 1]);
      await http().post(`${tasksUrl}/${task.id}/review`).set('Cookie', coach).send({ submissionId: sub, verdict: 'accepted' }).expect(409);
      task = (await http().post(`${tasksUrl}/${task.id}/review`).set('Cookie', coach).send({ submissionId: again.submissionsList[0].id, verdict: 'accepted', feedback: 'عالی بود.' }).expect(200)).body;
      expect(task).toMatchObject({ status: 'done', completedAt: expect.any(String) });
      await http().put(`${tasksUrl}/${task.id}`).set('Cookie', coach).send({ ...fields, dueOn: '2027-01-01', previousDueOn: '2027-01-01', version: task.updatedAt }).expect(409);

      // Cancelling needs a reason the company sees; the program task counts its use.
      const cancelled = (await http().post(`${tasksUrl}/${own.id}/cancel`).set('Cookie', coach).send({ reason: 'با جلسه‌ی منتورینگ جایگزین شد.' }).expect(200)).body;
      expect(cancelled).toMatchObject({ status: 'cancelled', closedNote: 'با جلسه‌ی منتورینگ جایگزین شد.' });
      saved = (await http().get(base).set('Cookie', admin).expect(200)).body;
      expect(saved.tasks[0].assigned).toBe(1);
      const dash = (await http().get('/workspace/company/dashboard').set('Cookie', cookie).expect(200)).body;
      expect(dash.tasks).toMatchObject({ open: 0, revision: 0, submitted: 0, next: null });
      const docs = (await http().get('/workspace/company/documents').set('Cookie', cookie).expect(200)).body;
      expect(docs.documents.filter((d: { source: string }) => d.source === 'task')).toHaveLength(2);
      // The company cannot reach coach routes; audit has the trail.
      await http().post(`${tasksUrl}/${own.id}/cancel`).set('Cookie', cookie).send({ reason: 'تلاش شرکت برای لغو.' }).expect(403);
      const actions = (await prisma.client.auditLog.findMany({ where: { entityId: companyId, action: { startsWith: 'task.' } } })).map((a) => a.action);
      expect(new Set(actions)).toEqual(new Set(['task.assigned', 'task.updated', 'task.submitted', 'task.reviewed', 'task.cancelled']));
    });

    it('reports (P-44): the admin schedules reporting, the company fills and sends, the coach asks for a revision and accepts', async () => {
      const admin = await signIn('09000000021');
      const coach = await signIn('09000000011');
      const base = `/admin/programs/${OPEN_PROGRAM}/reports`;
      const day = (n: number) => new Date(Date.now() + 3.5 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
      const r0 = (await http().get(base).set('Cookie', admin).expect(200)).body;
      expect(r0).toMatchObject({ editable: true, activities: [] });
      const form = r0.forms.find((f: { purpose: string }) => f.purpose === 'company_report');
      expect(form).toBeDefined();
      const reminders = { enabled: true, daysBefore: 3, repeat: true, intervalDays: 2, count: 3, notifyCoachOverdue: true, stopOn: null };
      const monthly = { title: 'گزارش ماهانه‌ی پیشرفت', description: 'پیشرفت ماه را گزارش کنید.', formVersionId: form.latest.versionId, submitter: 'any', schedule: { kind: 'recurring', firstDueOn: day(5), every: 'month', endOn: day(200) }, reminders };
      const once = { title: 'گزارش میان‌دوره', formVersionId: form.latest.versionId, submitter: 'owner', schedule: { kind: 'once', dueOn: day(30) }, reminders: { ...reminders, repeat: false } };
      await http().put(base).set('Cookie', coach).send({ activities: [monthly], version: r0.version }).expect(403);
      await http().put(base).set('Cookie', admin).send({ activities: [{ ...monthly, formVersionId: '00000000-0000-4000-8200-000000000052' }], version: r0.version }).expect(400);
      await http().put(base).set('Cookie', admin).send({ activities: [{ ...monthly, schedule: { ...monthly.schedule, endOn: day(1) } }], version: r0.version }).expect(400);
      let saved = (await http().put(base).set('Cookie', admin).send({ activities: [monthly, once], version: r0.version }).expect(200)).body;
      expect(saved.activities).toMatchObject([{ title: 'گزارش ماهانه‌ی پیشرفت', periods: 7, reports: 0, form: { name: form.name } }, { submitter: 'owner', periods: 1, reminders: { count: 1 } }]);

      const { cookie, companyId } = await accepted();
      const list = (await http().get('/workspace/company/reports').set('Cookie', cookie).expect(200)).body;
      expect(list).toMatchObject({ state: 'active', counts: { due: 2 }, upcoming: [{ activityTitle: 'گزارش ماهانه‌ی پیشرفت', dueOn: expect.any(String) }] });
      const row = list.reports.find((r: { activityTitle: string }) => r.activityTitle === 'گزارش ماهانه‌ی پیشرفت');
      expect(row).toMatchObject({ status: 'not_started', period: 1, periods: 7, reportId: null });
      const key = `${row.activityId}~${row.dueOn}`;
      const url = `/workspace/company/reports/${key}`;
      let rep = (await http().get(url).set('Cookie', cookie).expect(200)).body;
      expect(rep).toMatchObject({ canEdit: true, lockedReason: null, version: null, form: { definition: { sections: [{ fields: expect.any(Array) }] } } });
      // A future period is not open; an unknown key is not found.
      const upcomingKey = `${row.activityId}~${list.upcoming[0].dueOn}`;
      await http().get(`/workspace/company/reports/${upcomingKey}`).set('Cookie', cookie).expect(404);
      await http().get('/workspace/company/reports/nope').set('Cookie', cookie).expect(404);

      // Draft, stale save, file, incomplete send, complete send.
      rep = (await http().put(url).set('Cookie', cookie).send({ answers: { rpdone: 'دو نمایشگاه رفتیم.', other1: 'x' }, version: null }).expect(200)).body;
      expect(rep).toMatchObject({ status: 'draft', answers: { rpdone: 'دو نمایشگاه رفتیم.' } });
      expect(rep.answers).not.toHaveProperty('other1');
      await http().put(url).set('Cookie', cookie).send({ answers: {}, version: null }).expect(409);
      await http().post(`${url}/files`).query({ field: 'rpdone', name: 'x.pdf' }).set('Cookie', cookie).set('Content-Type', 'application/octet-stream').send(pdf).expect(400);
      const file = (await http().post(`${url}/files`).query({ field: 'rpdocs', name: 'بازدید.pdf' }).set('Cookie', cookie).set('Content-Type', 'application/octet-stream').send(pdf).expect(201)).body;
      const bad = await http().post(`${url}/submit`).set('Cookie', cookie).send({ answers: { rpdone: 'دو نمایشگاه رفتیم.', rpdocs: [file.id] }, version: rep.version }).expect(400);
      expect(bad.body.fields).toHaveProperty('rpblock');
      rep = (await http().get(url).set('Cookie', cookie).expect(200)).body;
      const answers = { rpdone: 'دو نمایشگاه رفتیم.', rpblock: 'ترخیص نمونه‌ها کند بود.', rpleads: 4, rpdocs: [file.id] };
      rep = (await http().post(`${url}/submit`).set('Cookie', cookie).send({ answers, version: rep.version }).expect(200)).body;
      expect(rep).toMatchObject({ status: 'submitted', canEdit: false, submissionsList: [{ number: 1, answers: { rpleads: 4 }, review: null }], files: { [file.id]: { name: 'بازدید.pdf' } } });
      await http().put(url).set('Cookie', cookie).send({ answers, version: rep.version }).expect(409);
      const other = await accepted();
      await http().get(`/coach/monitoring/${other.companyId}/reports/${key}`).set('Cookie', coach).expect(200);
      expect((await http().get(`/coach/monitoring/${other.companyId}/reports/${key}`).set('Cookie', coach).expect(200)).body.status).toBe('not_started');

      // Coach: queue, revision with feedback, resubmission, final outcome.
      const mon = (await http().get('/coach/monitoring').set('Cookie', coach).expect(200)).body;
      expect(mon.awaitingReview.some((r: { kind: string; id: string }) => r.kind === 'report' && r.id === key)).toBe(true);
      const staffUrl = `/coach/monitoring/${companyId}/reports`;
      expect((await http().get(staffUrl).set('Cookie', coach).expect(200)).body).toMatchObject({ configured: true, counts: { submitted: 1, due: 1 } });
      await http().get(`${staffUrl}/${key}/files/${file.id}`).set('Cookie', coach).expect(200);
      const sub = rep.submissionsList[0].id;
      await http().post(`${staffUrl}/${key}/review`).set('Cookie', coach).send({ submissionId: sub, verdict: 'revision' }).expect(400);
      await http().post(`${staffUrl}/${key}/review`).set('Cookie', cookie).send({ submissionId: sub, verdict: 'accepted' }).expect(403);
      let staff = (await http().post(`${staffUrl}/${key}/review`).set('Cookie', coach).send({ submissionId: sub, verdict: 'revision', feedback: 'نتیجه‌ی نمایشگاه‌ها را با عدد بنویسید.' }).expect(200)).body;
      expect(staff.status).toBe('revision');
      rep = (await http().get(url).set('Cookie', cookie).expect(200)).body;
      expect(rep).toMatchObject({ status: 'revision', canEdit: true, answers: { rpleads: 4 }, submissionsList: [{ review: { verdict: 'revision', feedback: 'نتیجه‌ی نمایشگاه‌ها را با عدد بنویسید.' } }] });
      rep = (await http().post(`${url}/submit`).set('Cookie', cookie).send({ answers: { ...answers, rpdone: 'دو نمایشگاه رفتیم و ۱۲ تماس گرفتیم.' }, version: rep.version }).expect(200)).body;
      expect(rep.submissionsList.map((s: { number: number }) => s.number)).toEqual([2, 1]);
      staff = (await http().post(`${staffUrl}/${key}/review`).set('Cookie', coach).send({ submissionId: rep.submissionsList[0].id, verdict: 'accepted', feedback: '' }).expect(200)).body;
      expect(staff.status).toBe('accepted');
      await http().put(url).set('Cookie', cookie).send({ answers, version: staff.version }).expect(409);

      // Dashboard, documents, archiving an activity and the audit trail.
      const dash = (await http().get('/workspace/company/dashboard').set('Cookie', cookie).expect(200)).body;
      expect(dash.reports).toMatchObject({ owed: 1, overdue: 0, next: { title: 'گزارش میان‌دوره' } });
      const docs = (await http().get('/workspace/company/documents').set('Cookie', cookie).expect(200)).body;
      expect(docs.documents.filter((d: { source: string }) => d.source === 'report')).toMatchObject([{ id: file.id, record: { href: `/workspace/tasks/reports/${key}` } }]);
      saved = (await http().put(base).set('Cookie', admin).send({ activities: [{ ...monthly, id: saved.activities[0].id }], version: saved.version }).expect(200)).body;
      expect(saved.activities).toMatchObject([{ reports: 1 }]);
      expect((await http().get('/workspace/company/reports').set('Cookie', cookie).expect(200)).body.reports).toHaveLength(1);
      const actions = (await prisma.client.auditLog.findMany({ where: { entityId: companyId, action: { startsWith: 'report.' } } })).map((a) => a.action);
      expect(actions.sort()).toEqual(['report.reviewed', 'report.reviewed', 'report.submitted', 'report.submitted']);
      expect(await prisma.client.auditLog.count({ where: { entityId: OPEN_PROGRAM, action: 'program.reports_updated' } })).toBe(2);
    });

    it('learning center (P-45): the admin builds the library and a course, the company learns and its progress is kept', async () => {
      const admin = await signIn('09000000021');
      const coach = await signIn('09000000011');
      const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.from([0, 0, 2, 0]), Buffer.from('isomiso2'), Buffer.alloc(4096, 1)]);
      const up = (body: Buffer, q: Record<string, string>, cookie = admin) => http().post('/admin/learning/library').query(q).set('Cookie', cookie).set('Content-Type', 'application/octet-stream').send(body);

      // Library: upload, metadata, video, permissions.
      await up(pdf, { name: 'x.pdf' }, coach).expect(403);
      await up(Buffer.from('not a file at all'), { name: 'x.txt' }).expect(400);
      let lib = (await up(pdf, { name: 'راهنمای اسناد صادراتی.pdf', title: '', category: 'اسناد صادرات' }).expect(201)).body;
      const doc = lib.resources.find((r: { file: { name: string } }) => r.file.name === 'راهنمای اسناد صادراتی.pdf');
      expect(doc).toMatchObject({ title: 'راهنمای اسناد صادراتی', category: 'اسناد صادرات', available: true, file: { kind: 'pdf' }, usage: [] });
      lib = (await up(mp4, { name: 'معرفی بازار.mp4', title: 'ویدئوی معرفی بازار هدف', category: 'بازاریابی' }).expect(201)).body;
      const video = lib.resources.find((r: { title: string }) => r.title === 'ویدئوی معرفی بازار هدف');
      expect(video.file.kind).toBe('video');
      lib = (await up(pdf, { name: 'چک‌لیست.pdf', title: 'چک‌لیست بسته‌بندی', category: 'اسناد صادرات' }).expect(201)).body;
      const hidden = lib.resources.find((r: { title: string }) => r.title === 'چک‌لیست بسته‌بندی');
      await http().put(`/admin/learning/library/${doc.id}`).set('Cookie', admin).send({ title: '', description: null, category: 'x', available: true }).expect(400);
      lib = (await http().put(`/admin/learning/library/${doc.id}`).set('Cookie', admin).send({ title: 'راهنمای اسناد صادراتی', description: 'فهرست اسناد لازم برای اولین محموله.', category: 'اسناد صادرات', available: true }).expect(200)).body;
      expect(lib.categories).toEqual(expect.arrayContaining(['اسناد صادرات', 'بازاریابی']));
      // Admin range request on the video answers 206.
      const part = await http().get(`/admin/learning/library/${video.id}/file`).set('Cookie', admin).set('Range', 'bytes=0-9').expect(206);
      expect(part.headers['content-range']).toBe(`bytes 0-9/${mp4.length}`);

      // Course: info, lessons, validation, stale saves.
      const info = { title: 'مبانی صادرات', summary: 'از انتخاب بازار تا اولین محموله.', objectives: ['انتخاب بازار هدف', 'آماده‌کردن اسناد'], status: 'draft', programIds: [OPEN_PROGRAM], version: null };
      await http().post('/admin/learning/courses').set('Cookie', coach).send(info).expect(403);
      await http().post('/admin/learning/courses').set('Cookie', admin).send({ ...info, programIds: ['00000000-0000-4000-8000-0000000000ff'] }).expect(400);
      let course = (await http().post('/admin/learning/courses').set('Cookie', admin).send(info).expect(201)).body;
      expect(course).toMatchObject({ title: 'مبانی صادرات', status: 'draft', version: 0, lessons: [], editable: true, learners: { started: 0, completed: 0 } });
      expect(course.library.map((p: { id: string }) => p.id)).toEqual(expect.arrayContaining([doc.id, video.id]));
      const cUrl = `/admin/learning/courses/${course.id}`;
      const lessons = [
        { id: null, title: 'انتخاب بازار هدف', body: 'بازارها را با سه معیار مقایسه کنید.', videoResourceId: video.id, resourceIds: [], minutes: 12 },
        { id: null, title: 'اسناد صادرات', body: 'اسناد لازم را آماده کنید.', videoResourceId: null, resourceIds: [doc.id, hidden.id], minutes: 8 },
      ];
      await http().put(`${cUrl}/lessons`).set('Cookie', admin).send({ lessons: [{ ...lessons[0], videoResourceId: doc.id }], version: 0 }).expect(400);
      await http().put(`${cUrl}/lessons`).set('Cookie', admin).send({ lessons: [{ ...lessons[1], resourceIds: [video.id] }], version: 0 }).expect(400);
      await http().put(`${cUrl}/lessons`).set('Cookie', admin).send({ lessons: [{ ...lessons[0], body: '', videoResourceId: null }], version: 0 }).expect(400);
      course = (await http().put(`${cUrl}/lessons`).set('Cookie', admin).send({ lessons, version: 0 }).expect(200)).body;
      expect(course.lessons).toMatchObject([{ title: 'انتخاب بازار هدف', videoResourceId: video.id }, { resourceIds: [doc.id, hidden.id] }]);
      await http().put(`${cUrl}/lessons`).set('Cookie', admin).send({ lessons, version: 0 }).expect(409);
      lib = (await http().get('/admin/learning/library').set('Cookie', admin).expect(200)).body;
      expect(lib.resources.find((r: { id: string }) => r.id === doc.id).usage).toMatchObject([{ courseTitle: 'مبانی صادرات', lessonTitle: 'اسناد صادرات' }]);

      // A draft course is invisible; before acceptance only the course list is shown.
      const { cookie, companyId } = await accepted();
      expect((await http().get('/workspace/company/learning').set('Cookie', cookie).expect(200)).body.courses.some((c: { id: string }) => c.id === course.id)).toBe(false);
      course = (await http().put(cUrl).set('Cookie', admin).send({ ...info, status: 'published', version: course.version }).expect(200)).body;
      await http().put(cUrl).set('Cookie', admin).send({ ...info, status: 'published', version: 0 }).expect(409);
      const applicant = await signIn('09000000002');
      const pre = (await http().get('/workspace/company/learning').set('Cookie', applicant).expect(200)).body;
      expect(pre.state).toBe('preview');
      await http().get(`/workspace/company/learning/courses/${course.id}`).set('Cookie', applicant).expect(403);
      await http().get(`/workspace/company/learning/resources/${doc.id}/file`).set('Cookie', applicant).expect(403);

      // Participant: list, course, lesson with video and resources, completion, idempotence.
      let view = (await http().get('/workspace/company/learning').set('Cookie', cookie).expect(200)).body;
      expect(view).toMatchObject({ state: 'active', resources: 2 });
      expect(view.courses.find((c: { id: string }) => c.id === course.id)).toMatchObject({ lessons: 2, done: 0, minutes: 20, hasVideo: true, status: 'not_started', nextLessonId: course.lessons[0].id });
      const [l1, l2] = course.lessons;
      const lUrl = (l: { id: string }) => `/workspace/company/learning/courses/${course.id}/lessons/${l.id}`;
      let lesson = (await http().get(lUrl(l1)).set('Cookie', cookie).expect(200)).body;
      expect(lesson).toMatchObject({ lesson: { position: 1, total: 2 }, video: { resourceId: video.id }, videoUnavailable: false, canComplete: true, done: null, prev: null, next: { id: l2.id } });
      const seek = await http().get(`/workspace/company/learning/resources/${video.id}/file`).set('Cookie', cookie).set('Range', 'bytes=100-').expect(206);
      expect(seek.headers['content-range']).toBe(`bytes 100-${mp4.length - 1}/${mp4.length}`);
      lesson = (await http().post(`${lUrl(l1)}/complete`).set('Cookie', cookie).expect(200)).body;
      expect(lesson).toMatchObject({ canComplete: false, done: { by: expect.any(String) } });
      await http().post(`${lUrl(l1)}/complete`).set('Cookie', cookie).expect(200);
      // The library withdraws one resource: the lesson shows it as unavailable and its file is closed.
      await http().post(`/admin/learning/library/${hidden.id}/archive`).set('Cookie', admin).expect(200);
      lesson = (await http().get(lUrl(l2)).set('Cookie', cookie).expect(200)).body;
      expect(lesson.resources).toMatchObject([{ id: doc.id, file: { kind: 'pdf' } }, { id: hidden.id, file: null }]);
      await http().get(`/workspace/company/learning/resources/${hidden.id}/file`).set('Cookie', cookie).expect(404);
      await http().get(`/workspace/company/learning/resources/${doc.id}/file`).set('Cookie', cookie).expect(200);
      const res = (await http().get('/workspace/company/learning/resources').set('Cookie', cookie).expect(200)).body;
      expect(res.resources.map((r: { id: string }) => r.id)).toEqual([doc.id]);
      await http().post(`${lUrl(l2)}/complete`).set('Cookie', cookie).expect(200);
      const cv = (await http().get(`/workspace/company/learning/courses/${course.id}`).set('Cookie', cookie).expect(200)).body;
      expect(cv).toMatchObject({ status: 'completed', done: 2, lessons: [{ done: { by: expect.any(String) } }, { done: { by: expect.any(String) } }] });

      // Removing a lesson some company completed archives it (history kept); the course still counts the rest.
      course = (await http().get(cUrl).set('Cookie', admin).expect(200)).body;
      expect(course.learners).toEqual({ started: 1, completed: 1 });
      course = (await http().put(`${cUrl}/lessons`).set('Cookie', admin).send({ lessons: [{ ...lessons[0], id: l1.id }], version: course.version }).expect(200)).body;
      expect(course.lessons).toHaveLength(1);
      expect(await prisma.client.lesson.count({ where: { id: l2.id, archivedAt: { not: null } } })).toBe(1);
      await http().get(lUrl(l2)).set('Cookie', cookie).expect(404);
      const actions = (await prisma.client.auditLog.findMany({ where: { action: { in: ['lesson.completed', 'course.completed'] }, data: { path: ['courseId'], equals: course.id } } })).map((a) => a.action).sort();
      expect(actions).toEqual(['course.completed', 'lesson.completed']);
      expect(await prisma.client.auditLog.count({ where: { entityId: course.id, action: { startsWith: 'course.' } } })).toBe(4);
      expect(companyId).toBeTruthy();
    });

    it('quizzes and learning progress (P-46): passing the quiz marks the lesson done; dashboard and coach see progress', async () => {
      const admin = await signIn('09000000021');
      const coach = await signIn('09000000011');
      const quiz = {
        passPercent: 60,
        questions: [
          { id: 'q1', text: 'کدام سند برای ترخیص لازم است؟', multiple: false, options: [{ id: 'a', text: 'گواهی مبدأ', correct: true }, { id: 'b', text: 'کارت ملی', correct: false }] },
          { id: 'q2', text: 'کدام‌ها هزینه‌ی صادرات‌اند؟', multiple: true, options: [{ id: 'a', text: 'حمل', correct: true }, { id: 'b', text: 'بیمه', correct: true }, { id: 'c', text: 'اجاره‌ی خانه', correct: false }] },
          { id: 'q3', text: 'اینکوترمز FOB یعنی؟', multiple: false, options: [{ id: 'a', text: 'تحویل روی عرشه', correct: true }, { id: 'b', text: 'تحویل درب انبار', correct: false }] },
        ],
      };
      const info = { title: 'آزمون‌دار', summary: 'دوره‌ی آزمون‌دار.', objectives: [], status: 'published', programIds: [OPEN_PROGRAM], version: null };
      let course = (await http().post('/admin/learning/courses').set('Cookie', admin).send(info).expect(201)).body;
      const bad = { ...quiz, questions: [{ ...quiz.questions[0], options: [{ id: 'a', text: 'x', correct: true }, { id: 'b', text: 'y', correct: true }] }] };
      const lessons = [
        { id: null, title: 'خواندن', body: 'متن درس.', videoResourceId: null, resourceIds: [], minutes: 5 },
        { id: null, title: 'آزمون پایانی', body: '', videoResourceId: null, resourceIds: [], minutes: 10, quiz },
      ];
      await http().put(`/admin/learning/courses/${course.id}/lessons`).set('Cookie', admin).send({ lessons: [{ ...lessons[1], quiz: bad }], version: 0 }).expect(400);
      course = (await http().put(`/admin/learning/courses/${course.id}/lessons`).set('Cookie', admin).send({ lessons, version: 0 }).expect(200)).body;
      expect(course.lessons[1]).toMatchObject({ quiz: { passPercent: 60 }, attempts: 0 });
      const [l1, l2] = course.lessons;

      const { cookie, companyId } = await accepted();
      const url = `/workspace/company/learning/courses/${course.id}/lessons/${l2.id}`;
      let lesson = (await http().get(url).set('Cookie', cookie).expect(200)).body;
      expect(lesson).toMatchObject({ canComplete: false, canAttempt: true, quiz: { passPercent: 60, attempts: 0, last: null } });
      expect(JSON.stringify(lesson.quiz)).not.toContain('correct');
      await http().post(`${url}/complete`).set('Cookie', cookie).expect(400);
      const inc = await http().post(`${url}/quiz`).set('Cookie', cookie).send({ answers: { q1: ['a'] } }).expect(400);
      expect(Object.keys(inc.body.fields).sort()).toEqual(['q2', 'q3']);
      await http().post(`${url}/quiz`).set('Cookie', cookie).send({ answers: { q1: ['a', 'b'], q2: ['a'], q3: ['a'] } }).expect(400);
      lesson = (await http().post(`${url}/quiz`).set('Cookie', cookie).send({ answers: { q1: ['b'], q2: ['a'], q3: ['a'] } }).expect(200)).body;
      expect(lesson).toMatchObject({ done: null, canAttempt: true, quiz: { attempts: 1, last: { score: 33, passed: false, correct: { q1: false, q2: false, q3: true }, answers: { q2: ['a'] } } } });
      lesson = (await http().post(`${url}/quiz`).set('Cookie', cookie).send({ answers: { q1: ['a'], q2: ['b', 'a'], q3: ['b'] } }).expect(200)).body;
      expect(lesson).toMatchObject({ done: { by: expect.any(String) }, canAttempt: false, quiz: { attempts: 2, last: { score: 67, passed: true } } });
      await http().post(`${url}/quiz`).set('Cookie', cookie).send({ answers: { q1: ['a'], q2: ['a', 'b'], q3: ['a'] } }).expect(409);

      // Dashboard and coach monitoring show progress; the coach sees quiz results.
      const dash = (await http().get('/workspace/company/dashboard').set('Cookie', cookie).expect(200)).body;
      expect(dash.learning).toMatchObject({ next: { courseId: expect.any(String) } });
      expect(dash.learning.done).toBeGreaterThanOrEqual(1);
      const mon = (await http().get('/coach/monitoring').set('Cookie', coach).expect(200)).body;
      expect(mon.rows.find((r: { companyId: string }) => r.companyId === companyId).learning.done).toBe(1);
      const staff = (await http().get(`/coach/monitoring/${companyId}/learning`).set('Cookie', coach).expect(200)).body;
      const sc = staff.courses.find((c: { id: string }) => c.id === course.id);
      expect(sc).toMatchObject({ done: 1, lessons: 2, lessonsList: [{ id: l1.id, done: null, quiz: null }, { id: l2.id, done: { by: expect.any(String) }, quiz: { attempts: 2, best: 67, passed: true, passPercent: 60 } }] });
      await http().get(`/coach/monitoring/${companyId}/learning`).set('Cookie', cookie).expect(403);

      // Removing the quiz lesson keeps it (attempts are history); attempts keep the quiz as it was.
      course = (await http().get(`/admin/learning/courses/${course.id}`).set('Cookie', admin).expect(200)).body;
      expect(course.lessons[1].attempts).toBe(2);
      await http().put(`/admin/learning/courses/${course.id}/lessons`).set('Cookie', admin).send({ lessons: [{ ...lessons[0], id: l1.id }], version: course.version }).expect(200);
      expect(await prisma.client.lesson.count({ where: { id: l2.id, archivedAt: { not: null } } })).toBe(1);
      expect(await prisma.client.quizAttempt.count({ where: { lessonId: l2.id } })).toBe(2);
    });

    it('unified calendar (P-47): types, coach and admin events, conflicts, reschedule history, visibility and tasks', async () => {
      const admin = await signIn('09000000021');
      const coach = await signIn('09000000011');
      const mentor = await signIn('09000000012');
      const types = (await http().get('/admin/calendar/types').set('Cookie', admin).expect(200)).body;
      expect(types.filter((t: { system: boolean }) => t.system)).toHaveLength(10);
      const coaching = types.find((t: { key: string }) => t.key === 'coaching');
      await http().put(`/admin/calendar/types/${coaching.id}`).set('Cookie', admin).send({ label: coaching.label, tone: 'primary', archived: true }).expect(400);
      await http().post('/admin/calendar/types').set('Cookie', coach).send({ label: 'کارگاه', tone: 'accent' }).expect(403);
      const withWorkshop = (await http().post('/admin/calendar/types').set('Cookie', admin).send({ label: `کارگاه ${Date.now()}`, tone: 'accent' }).expect(201)).body;
      expect(withWorkshop.length).toBe(types.length + 1);
      await http().get('/coach/calendar?from=2027-01-01&to=2027-01-31').set('Cookie', mentor).expect(403);

      const { companyId } = await accepted();
      const opts = (await http().get('/coach/calendar/options').set('Cookie', coach).expect(200)).body;
      expect(opts).toMatchObject({ programRequired: true });
      expect(opts.programs.map((p: { id: string }) => p.id)).toContain(OPEN_PROGRAM);
      const mentorId = opts.people.find((p: { role: string; programIds: string[] }) => p.role.includes('منتور') && p.programIds.includes(OPEN_PROGRAM)).id;
      const memberId = opts.people.find((p: { companyId: string | null }) => p.companyId === companyId).id;
      const coachId = (await prisma.client.user.findUniqueOrThrow({ where: { mobile: '09000000011' } })).id;
      const at = (day: string, hm: string) => zonedInstant(day, hm, 'Asia/Tehran').toISOString();
      const day = tehranYmd(new Date(Date.now() + 3 * 86_400_000));
      const base = { title: 'جلسه‌ی کوچینگ ماهانه', typeId: coaching.id, startsAt: at(day, '10:00'), endsAt: at(day, '11:00'), programId: OPEN_PROGRAM, companyId, responsibleId: coachId, participantIds: [mentorId, memberId], location: 'اتاق بازرگانی اصفهان' };

      const noProgram = await http().post('/coach/calendar/events').set('Cookie', coach).send({ ...base, programId: null }).expect(400);
      expect(noProgram.body.fields.programId).toBeDefined();
      await http().post('/coach/calendar/events').set('Cookie', coach).send({ ...base, endsAt: base.startsAt }).expect(400);
      const firstRes = await http().post('/coach/calendar/events').set('Cookie', coach).send(base);
      expect(firstRes.status, JSON.stringify(firstRes.body)).toBe(201);
      const first = firstRes.body;
      expect(first).toMatchObject({ status: 'scheduled', canManage: true, conflict: false, program: { id: OPEN_PROGRAM }, company: { id: companyId }, version: 1 });
      expect(first.participants.people.map((p: { id: string }) => p.id).sort()).toEqual([mentorId, memberId].sort());

      // Overlap with the same mentor: warned, then saved on purpose.
      const clash = { ...base, title: 'جلسه‌ی منتورینگ', companyId: null, participantIds: [mentorId], startsAt: at(day, '10:30'), endsAt: at(day, '12:00') };
      const warn = await http().post('/coach/calendar/events').set('Cookie', coach).send(clash).expect(409);
      expect(warn.body).toMatchObject({ code: 'conflict', conflicts: [{ id: first.id, shared: expect.arrayContaining(['کوچ آزمایشی', 'منتور آزمایشی']) }] });
      const second = (await http().post('/coach/calendar/events').set('Cookie', coach).send({ ...clash, acknowledgeConflicts: true }).expect(201)).body;
      expect(second.conflict).toBe(true);
      let view = (await http().get(`/coach/calendar?from=${day}&to=${day}&conflicts=1`).set('Cookie', coach).expect(200)).body;
      expect(view.events.map((e: { id: string }) => e.id).sort()).toEqual([first.id, second.id].sort());

      // Rescheduling needs a reason and keeps history; an old version is refused.
      await http().put(`/coach/calendar/events/${second.id}`).set('Cookie', coach).send({ ...clash, startsAt: at(day, '14:00'), endsAt: at(day, '15:00'), version: 1 }).expect(400);
      const moved = (await http().put(`/coach/calendar/events/${second.id}`).set('Cookie', coach).send({ ...clash, startsAt: at(day, '14:00'), endsAt: at(day, '15:00'), reason: 'هم‌زمانی با جلسه‌ی کوچینگ', version: 1 }).expect(200)).body;
      expect(moved).toMatchObject({ rescheduled: true, conflict: false, version: 2, history: [{ kind: 'rescheduled', reason: 'هم‌زمانی با جلسه‌ی کوچینگ', details: [{ label: 'زمان', time: true }] }, { kind: 'created' }] });
      await http().put(`/coach/calendar/events/${second.id}`).set('Cookie', coach).send({ ...clash, title: 'دیگر', version: 1 }).expect(409);

      // A platform-wide admin event: every coach sees it, only its organizer or an admin changes it.
      const aopts = (await http().get('/admin/calendar/options').set('Cookie', admin).expect(200)).body;
      expect(aopts.programRequired).toBe(false);
      const pub = (await http().post('/admin/calendar/events').set('Cookie', admin).send({ ...base, title: 'نشست عمومی', programId: null, companyId: null, participantIds: [], responsibleId: null, startsAt: at(day, '16:00'), endsAt: at(day, '17:00') }).expect(201)).body;
      view = (await http().get(`/coach/calendar?from=${day}&to=${day}`).set('Cookie', coach).expect(200)).body;
      expect(view.events.find((e: { id: string }) => e.id === pub.id)).toMatchObject({ canManage: false, program: null });
      await http().post(`/coach/calendar/events/${pub.id}/cancel`).set('Cookie', coach).send({ reason: 'لغو', version: 1 }).expect(403);
      await http().post(`/admin/calendar/events/${pub.id}/complete`).set('Cookie', admin).send({ version: 1 }).expect(400);

      // Cancelled events stay, with the reason, and can't change any more.
      const cancelled = (await http().post(`/coach/calendar/events/${second.id}/cancel`).set('Cookie', coach).send({ reason: 'منتور در سفر است.', version: 2 }).expect(200)).body;
      expect(cancelled).toMatchObject({ status: 'cancelled', cancelReason: 'منتور در سفر است.', canManage: false });
      await http().put(`/coach/calendar/events/${second.id}`).set('Cookie', coach).send({ ...clash, version: 3 }).expect(400);

      // Tasks show beside events (never in conflicts), and filters narrow the list.
      await http().post(`/coach/monitoring/${companyId}/tasks`).set('Cookie', coach).send({ title: 'گزارش بازار', description: 'گزارش کوتاه.', dueOn: day }).expect(201);
      view = (await http().get(`/admin/calendar?from=${day}&to=${day}&companyId=${companyId}`).set('Cookie', admin).expect(200)).body;
      expect(view.tasks.map((t: { title: string }) => t.title)).toContain('گزارش بازار');
      expect(view.events.map((e: { id: string }) => e.id)).toEqual([first.id]);
      expect(view).toMatchObject({ canCreate: true, canManageTypes: true });
      view = (await http().get(`/admin/calendar?from=${day}&to=${day}&status=cancelled`).set('Cookie', admin).expect(200)).body;
      expect(view.tasks).toEqual([]);
      expect(view.events.map((e: { id: string }) => e.id)).toContain(second.id);
      const audit = await prisma.client.auditLog.findMany({ where: { entityId: second.id }, select: { action: true } });
      expect(audit.map((a) => a.action).sort()).toEqual(['event.cancelled', 'event.created', 'event.rescheduled']);
    });

    it('workspace calendars (P-48): mentor, evaluator and council see their own events; a company sees and plans only its own', async () => {
      const admin = await signIn('09000000021');
      const coach = await signIn('09000000011');
      const mentor = await signIn('09000000012');
      const evaluator = await signIn('09000000013');
      const council = await signIn('09000000014');
      const types = (await http().get('/admin/calendar/types').set('Cookie', admin).expect(200)).body;
      const type = (key: string) => types.find((t: { key: string }) => t.key === key).id as string;
      const { cookie: own, companyId } = await accepted();
      const { cookie: other, companyId: otherId } = await accepted();
      const applicant = await appliedCompany();
      const idOf = async (mobile: string) => (await prisma.client.user.findUniqueOrThrow({ where: { mobile } })).id;
      const [mentorId, evaluatorId, councilId, coachId] = await Promise.all(['09000000012', '09000000013', '09000000014', '09000000011'].map(idOf));
      const opts = (await http().get('/coach/calendar/options').set('Cookie', coach).expect(200)).body;
      const memberOf = (c: string) => opts.people.find((p: { companyId: string | null }) => p.companyId === c).id as string;
      const at = (day: string, hm: string) => zonedInstant(day, hm, 'Asia/Tehran').toISOString();
      const day = tehranYmd(new Date(Date.now() + 9 * 86_400_000));
      const range = `from=${day}&to=${day}`;

      // A class for two companies, led by the coach, with the mentor and both teams.
      const cls = (await http().post('/coach/calendar/events').set('Cookie', coach).send({
        title: 'کلاس قیمت‌گذاری صادراتی', typeId: type('class'), startsAt: at(day, '09:00'), endsAt: at(day, '10:30'), programId: OPEN_PROGRAM, companyId,
        companyIds: [otherId], responsibleId: coachId, participantIds: [mentorId, memberOf(companyId), memberOf(otherId)], notes: 'یادداشت داخلی کوچ', acknowledgeConflicts: true,
      }).expect(201)).body;
      const evalSession = (await http().post('/admin/calendar/events').set('Cookie', admin).send({
        title: 'جلسه‌ی ارزیابی تخصصی', typeId: type('specialized_evaluation'), startsAt: at(day, '11:00'), endsAt: at(day, '12:00'), programId: OPEN_PROGRAM, companyId: otherId,
        participantIds: [evaluatorId, councilId], acknowledgeConflicts: true,
      }).expect(201)).body;

      // Mentor: only what they attend; plans staff-only events in their programs.
      let view = (await http().get(`/mentor/calendar?${range}`).set('Cookie', mentor).expect(200)).body;
      expect(view.events.map((e: { id: string }) => e.id)).toEqual([cls.id]);
      expect(view).toMatchObject({ tasks: [], canCreate: true, filters: { programs: [], companies: [], people: [] } });
      const mopts = (await http().get('/mentor/calendar/options').set('Cookie', mentor).expect(200)).body;
      expect(mopts.companies).toEqual([]);
      expect(mopts.people.every((p: { companyId: string | null }) => p.companyId === null)).toBe(true);
      const prep = { title: 'هماهنگی منتورها', typeId: type('mentoring'), startsAt: at(day, '15:00'), endsAt: at(day, '16:00'), programId: OPEN_PROGRAM, participantIds: [coachId] };
      await http().post('/mentor/calendar/events').set('Cookie', mentor).send({ ...prep, companyId }).expect(400);
      const mine = (await http().post('/mentor/calendar/events').set('Cookie', mentor).send(prep).expect(201)).body;
      expect(mine).toMatchObject({ canManage: true, organizer: { id: mentorId } });
      await http().post(`/mentor/calendar/events/${cls.id}/cancel`).set('Cookie', mentor).send({ reason: 'منتور نمی‌تواند لغو کند.', version: 1 }).expect(403);
      expect((await http().get('/mentor/calendar/upcoming').set('Cookie', mentor).expect(200)).body.map((e: { id: string }) => e.id)).toEqual(expect.arrayContaining([cls.id, mine.id]));

      // Evaluator shares the mentor workspace; council has its own calendar.
      view = (await http().get(`/mentor/calendar?${range}`).set('Cookie', evaluator).expect(200)).body;
      expect(view.events.map((e: { id: string }) => e.id)).toEqual([evalSession.id]);
      view = (await http().get(`/council/calendar?${range}`).set('Cookie', council).expect(200)).body;
      expect(view.events.map((e: { id: string }) => e.id)).toEqual([evalSession.id]);
      await http().get(`/council/calendar?${range}`).set('Cookie', mentor).expect(403);

      // Company: its own events and tasks; never other companies, their people or internal notes.
      view = (await http().get(`/workspace/company/calendar?${range}`).set('Cookie', own).expect(200)).body;
      expect(view.events.map((e: { id: string }) => e.id)).toEqual([cls.id]);
      expect(view).toMatchObject({ canCreate: true, canManageTypes: false });
      const seen = (await http().get(`/workspace/company/calendar/events/${cls.id}`).set('Cookie', own).expect(200)).body;
      expect(seen).toMatchObject({ notes: '', canManage: false, conflicts: [], participants: { companies: [] } });
      expect(seen.participants.people.map((p: { id: string }) => p.id).sort()).toEqual([mentorId, memberOf(companyId)].sort());
      expect(JSON.stringify(seen)).not.toContain(otherId);
      await http().get(`/workspace/company/calendar/events/${evalSession.id}`).set('Cookie', own).expect(404);
      const otherView = (await http().get(`/workspace/company/calendar/events/${cls.id}`).set('Cookie', other).expect(200)).body;
      expect(otherView.company).toBeNull();
      expect(otherView.participants.companies.map((c: { id: string }) => c.id)).toEqual([otherId]);

      // A participant plans its own team meeting with its coach; nothing outside its company.
      const copts = (await http().get('/workspace/company/calendar/options').set('Cookie', own).expect(200)).body;
      expect(copts.companies.map((c: { id: string }) => c.id)).toEqual([companyId]);
      expect(copts.people.some((p: { companyId: string | null }) => p.companyId && p.companyId !== companyId)).toBe(false);
      const team = { title: 'جلسه‌ی داخلی تیم', typeId: type('other'), startsAt: at(day, '17:00'), endsAt: at(day, '18:00'), programId: OPEN_PROGRAM, companyId, participantIds: [coachId] };
      await http().post('/workspace/company/calendar/events').set('Cookie', own).send({ ...team, companyId: otherId }).expect(400);
      await http().post('/workspace/company/calendar/events').set('Cookie', own).send({ ...team, responsibleId: coachId }).expect(400);
      await http().post('/workspace/company/calendar/events').set('Cookie', own).send({ ...team, companyIds: [otherId] }).expect(400);
      const planned = (await http().post('/workspace/company/calendar/events').set('Cookie', own).send(team).expect(201)).body;
      expect(planned).toMatchObject({ canManage: true, company: { id: companyId } });
      view = (await http().get(`/coach/calendar?${range}&companyId=${companyId}`).set('Cookie', coach).expect(200)).body;
      expect(view.events.map((e: { id: string }) => e.id)).toContain(planned.id);
      expect((await http().get('/workspace/company/calendar/upcoming').set('Cookie', own).expect(200)).body.map((e: { id: string }) => e.id)).toEqual(expect.arrayContaining([cls.id, planned.id]));

      // An applicant reads but does not plan.
      const aview = (await http().get(`/workspace/company/calendar?${range}`).set('Cookie', applicant.cookie).expect(200)).body;
      expect(aview).toMatchObject({ events: [], canCreate: false });
      await http().post('/workspace/company/calendar/events').set('Cookie', applicant.cookie).send(team).expect(403);
    });

    it('mentorship (P-49): profile, company request, coach recommendation, decisions, sessions in the calendar and reports', async () => {
      const coach = await signIn('09000000011');
      const mentor = await signIn('09000000012');
      const evaluator = await signIn('09000000013');
      const mentorId = (await prisma.client.user.findUniqueOrThrow({ where: { mobile: '09000000012' } })).id;
      const { cookie: company, companyId } = await accepted();
      const applicant = await appliedCompany();

      // The mentor's professional profile feeds the directory; evaluators have no mentorship module.
      await http().put('/mentor/mentorship/profile').set('Cookie', mentor).send({ headline: 'مشاور صادرات', expertise: [] }).expect(400);
      const profile = (await http().put('/mentor/mentorship/profile').set('Cookie', mentor).send({ headline: 'مشاور صادرات به کشورهای حاشیه‌ی خلیج فارس', expertise: ['بازار امارات', 'قیمت‌گذاری صادراتی'], languages: ['فارسی', 'انگلیسی'], experienceYears: 12 }).expect(200)).body;
      expect(profile).toMatchObject({ available: true, expertise: ['بازار امارات', 'قیمت‌گذاری صادراتی'] });
      await http().get('/mentor/mentorship/profile').set('Cookie', evaluator).expect(403);

      // Company: directory of its program's mentors; applicants read only.
      let view = (await http().get('/workspace/company/mentorship').set('Cookie', company).expect(200)).body;
      expect(view.canRequest).toBe(true);
      expect(view.mentors.find((m: { id: string }) => m.id === mentorId)).toMatchObject({ profile: { headline: profile.headline } });
      const aview = (await http().get('/workspace/company/mentorship').set('Cookie', applicant.cookie).expect(200)).body;
      expect(aview).toMatchObject({ canRequest: false, mentors: [] });
      await http().post('/workspace/company/mentorship/requests').set('Cookie', applicant.cookie).send({ mentorId, topic: 'ورود به بازار', need: 'برای ورود به بازار امارات راهنمایی می‌خواهیم.' }).expect(403);

      const asked = (await http().post('/workspace/company/mentorship/requests').set('Cookie', company).send({ mentorId, topic: 'ورود به بازار امارات', need: 'برای قیمت‌گذاری و انتخاب توزیع‌کننده در امارات راهنمایی می‌خواهیم.' }).expect(201)).body;
      expect(asked).toMatchObject({ status: 'pending', source: 'company', mentor: { id: mentorId }, canDecide: false });
      await http().post('/workspace/company/mentorship/requests').set('Cookie', company).send({ mentorId, topic: 'تکراری', need: 'درخواست تکراری از همان منتور.' }).expect(400);
      const open = (await http().post('/workspace/company/mentorship/requests').set('Cookie', company).send({ topic: 'بسته‌بندی صادراتی', need: 'منتوری برای طراحی بسته‌بندی صادراتی پیشنهاد دهید.' }).expect(201)).body;
      expect(open).toMatchObject({ mentor: null, status: 'pending' });

      // Mentor sees the request with the company's context; rejection needs a reason the company sees.
      const mine = (await http().get('/mentor/mentorship/requests?status=pending').set('Cookie', mentor).expect(200)).body;
      expect(mine.map((r: { id: string }) => r.id)).toContain(asked.id);
      expect(mine.map((r: { id: string }) => r.id)).not.toContain(open.id);
      const seen = (await http().get(`/mentor/mentorship/requests/${asked.id}`).set('Cookie', mentor).expect(200)).body;
      expect(seen).toMatchObject({ canDecide: true, context: { team: [expect.objectContaining({ name: expect.any(String) })] } });
      await http().post(`/mentor/mentorship/requests/${open.id}/decision`).set('Cookie', mentor).send({ decision: 'approve', version: 1 }).expect(404);
      await http().post(`/mentor/mentorship/requests/${asked.id}/decision`).set('Cookie', mentor).send({ decision: 'reject', reason: '', version: 1 }).expect(400);
      const approved = (await http().post(`/mentor/mentorship/requests/${asked.id}/decision`).set('Cookie', mentor).send({ decision: 'approve', version: 1 }).expect(200)).body;
      expect(approved).toMatchObject({ status: 'approved', decidedBy: { role: 'منتور' }, canSchedule: true, canReport: true });
      await http().post(`/mentor/mentorship/requests/${asked.id}/decision`).set('Cookie', mentor).send({ decision: 'reject', reason: 'دیر شد.', version: 2 }).expect(400);

      // Coach recommends for the open request, then rejects it with a reason; approving without a mentor is refused.
      await http().post(`/coach/mentorship/requests/${open.id}/decision`).set('Cookie', coach).send({ decision: 'approve', version: 1 }).expect(400);
      const rec = (await http().post(`/coach/mentorship/requests/${open.id}/recommend`).set('Cookie', coach).send({ mentorId, note: 'تجربه‌ی بسته‌بندی دارد.', version: 1 }).expect(200)).body;
      expect(rec).toMatchObject({ mentor: { id: mentorId }, recommendedBy: { name: 'کوچ آزمایشی' }, canRecommend: false, canDecide: true });
      const rejected = (await http().post(`/coach/mentorship/requests/${open.id}/decision`).set('Cookie', coach).send({ decision: 'reject', reason: 'فعلاً منتور بسته‌بندی در برنامه نداریم.', version: 2 }).expect(200)).body;
      expect(rejected).toMatchObject({ status: 'rejected', decidedBy: { role: 'کوچ' } });
      const cview = (await http().get(`/workspace/company/mentorship/requests/${open.id}`).set('Cookie', company).expect(200)).body;
      expect(cview).toMatchObject({ status: 'rejected', rejectReason: 'فعلاً منتور بسته‌بندی در برنامه نداریم.', canDecide: false });

      // Sessions go into the unified calendar; reports follow a started session.
      const at = (d: string, hm: string) => zonedInstant(d, hm, 'Asia/Tehran').toISOString();
      const future = tehranYmd(new Date(Date.now() + 12 * 86_400_000));
      const sess = (await http().post(`/mentor/mentorship/requests/${asked.id}/sessions`).set('Cookie', mentor).send({ title: 'جلسه‌ی اول منتورینگ', startsAt: at(future, '10:00'), endsAt: at(future, '11:00'), withCoach: true, acknowledgeConflicts: true }).expect(201)).body;
      expect(sess.sessionsList).toHaveLength(1);
      const ev = sess.sessionsList[0].event;
      expect(ev).toMatchObject({ type: { label: expect.any(String) }, company: { id: companyId } });
      const cal = (await http().get(`/workspace/company/calendar?from=${future}&to=${future}`).set('Cookie', company).expect(200)).body;
      expect(cal.events.map((e: { id: string }) => e.id)).toContain(ev.id);
      const coachCal = (await http().get(`/coach/calendar/events/${ev.id}`).set('Cookie', coach).expect(200)).body;
      expect(coachCal.participants.people.map((p: { name: string }) => p.name)).toEqual(expect.arrayContaining(['منتور آزمایشی', 'کوچ آزمایشی']));
      const report = { issues: 'قیمت تمام‌شده', recommendations: 'محاسبه‌ی قیمت FOB', nextSteps: 'تهیه‌ی جدول قیمت', followUp: 'ارسال جدول به منتور' };
      await http().put(`/mentor/mentorship/requests/${asked.id}/sessions/${ev.id}/report`).set('Cookie', mentor).send(report).expect(400);
      const past = await prisma.client.calendarEvent.update({ where: { id: ev.id }, data: { startsAt: new Date(Date.now() - 2 * 3_600_000), endsAt: new Date(Date.now() - 3_600_000) } });
      expect(past.id).toBe(ev.id);
      await http().put(`/coach/mentorship/requests/${asked.id}/sessions/${ev.id}/report`).set('Cookie', coach).send(report).expect(404);
      const written = (await http().put(`/mentor/mentorship/requests/${asked.id}/sessions/${ev.id}/report`).set('Cookie', mentor).send(report).expect(200)).body;
      expect(written.sessionsList[0].report).toMatchObject({ followUpDone: false, version: 1, author: { id: mentorId } });
      await http().put(`/mentor/mentorship/requests/${asked.id}/sessions/${ev.id}/report`).set('Cookie', mentor).send({ ...report, followUpDone: true, version: 9 }).expect(409);
      await http().put(`/mentor/mentorship/requests/${asked.id}/sessions/${ev.id}/report`).set('Cookie', mentor).send({ ...report, followUpDone: true, version: 1 }).expect(200);
      const companySees = (await http().get(`/workspace/company/mentorship/requests/${asked.id}`).set('Cookie', company).expect(200)).body;
      expect(companySees.sessionsList[0].report).toMatchObject({ recommendations: 'محاسبه‌ی قیمت FOB', followUpDone: true });
      expect(companySees.mentorProfile).toMatchObject({ headline: profile.headline });
      const sum = (await http().get('/mentor/mentorship/summary').set('Cookie', mentor).expect(200)).body;
      expect(sum.active).toBeGreaterThanOrEqual(1);
      const companies = (await http().get('/mentor/mentorship/companies').set('Cookie', mentor).expect(200)).body;
      expect(companies.map((r: { id: string }) => r.id)).toContain(asked.id);

      // Coach starts a recommendation for a company directly.
      const direct = (await http().post('/coach/mentorship/recommendations').set('Cookie', coach).send({ companyId, mentorId, topic: 'مذاکره با خریدار', need: 'آمادگی برای جلسه با خریدار اماراتی.', note: '' }).expect(201)).body;
      expect(direct).toMatchObject({ source: 'coach', status: 'pending', mentor: { id: mentorId } });
      const audit = await prisma.client.auditLog.findMany({ where: { entityId: asked.id }, select: { action: true } });
      expect(audit.map((a) => a.action)).toEqual(expect.arrayContaining(['mentorship.requested', 'mentorship.approved', 'mentorship_report.created', 'mentorship_report.updated']));
    });

    it('graduation and performance (P-53): admin confirms graduation, company keeps read-only records and sees the final summary only', async () => {
      const admin = await signIn('09000000021');
      const coach = await signIn('09000000011');
      const { cookie: company, companyId } = await accepted();
      const applicant = await appliedCompany();

      const before = (await http().get('/workspace/company/performance').set('Cookie', company).expect(200)).body;
      expect(before).toMatchObject({ position: 'participant', graduation: null, graduatedAt: null, program: expect.objectContaining({ id: OPEN_PROGRAM }) });
      expect(before.history.length).toBeGreaterThanOrEqual(2);
      await http().get('/workspace/company/performance').set('Cookie', applicant.cookie).expect(403);

      const detail = (await http().get(`/admin/companies/${companyId}`).set('Cookie', admin).expect(200)).body;
      const e = detail.enrollments.find((x: { programId: string }) => x.programId === OPEN_PROGRAM);
      expect(e).toMatchObject({ canGraduate: true, graduation: null });
      const body = { summary: 'شرکت همه‌ی فازهای برنامه را به پایان رساند و نخستین صادرات به امارات انجام شد.', internalNote: 'برای دوره‌ی منتورینگ پس از یک سال پیگیری شود.', expectedUpdatedAt: e.updatedAt };
      await http().post(`/admin/companies/enrollments/${e.id}/graduate`).set('Cookie', coach).send(body).expect(403);
      await http().post(`/admin/companies/enrollments/${e.id}/graduate`).set('Cookie', admin).send({ ...body, summary: 'کوتاه' }).expect(400);
      await http().post(`/admin/companies/enrollments/${e.id}/graduate`).set('Cookie', admin).send({ ...body, expectedUpdatedAt: new Date(0).toISOString() }).expect(409);
      const after = (await http().post(`/admin/companies/enrollments/${e.id}/graduate`).set('Cookie', admin).send(body).expect(200)).body.enrollments.find((x: { id: string }) => x.id === e.id);
      expect(after).toMatchObject({ subStatus: 'graduated', canGraduate: false, graduation: expect.objectContaining({ internalNote: body.internalNote, summary: body.summary }) });
      await http().post(`/admin/companies/enrollments/${e.id}/graduate`).set('Cookie', admin).send({ ...body, expectedUpdatedAt: after.updatedAt }).expect(400);

      const perf = (await http().get('/workspace/company/performance').set('Cookie', company).expect(200)).body;
      expect(perf).toMatchObject({ position: 'graduated', graduatedAt: expect.any(String), graduation: { summary: body.summary } });
      expect(JSON.stringify(perf)).not.toContain(body.internalNote);
      expect(perf.history[0].label).toBeTruthy();
      expect((await http().get('/workspace/company/dashboard').set('Cookie', company).expect(200)).body.graduatedAt).toBeTruthy();
      // Active workflows close: the company can no longer start a conversation with coaches.
      await http().post('/workspace/company/coach/conversations').set('Cookie', company).send({ subject: 'پرسش تازه', body: 'آیا هنوز می‌توانیم بپرسیم؟' }).expect(403);
      expect(await prisma.client.auditLog.count({ where: { action: 'enrollment.graduated', entityId: companyId } })).toBe(1);
    });

    it('project evaluation (P-54): a coach asks after a milestone, council members review independently, the averaged result stays internal', async () => {
      const admin = await signIn('09000000021');
      const coach = await signIn('09000000011');
      const first = await signIn('09000000014');
      const second = await signIn('09000000015');
      const mentor = await signIn('09000000012');
      const { cookie: company, companyId } = await accepted();
      const base = `/coach/monitoring/${companyId}/evaluations`;
      const ask = { milestoneId: null, title: 'ورود به بازار امارات', summary: 'نخستین محموله به دبی رسید و قرارداد نماینده امضا شد.', note: 'لطفاً کیفیت تحویل‌ها را هم بسنجید.' };

      // No form yet: the coach cannot ask.
      const adminView = (await http().get(`/admin/programs/${OPEN_PROGRAM}/evaluations`).set('Cookie', admin).expect(200)).body;
      const choice = adminView.choices.find((c: { purpose: string }) => c.purpose === 'project_evaluation');
      expect(choice).toBeTruthy();
      expect(adminView.councilMembers).toBe(2);
      await http().put(`/admin/programs/${OPEN_PROGRAM}/evaluations/form`).set('Cookie', admin).send({ formVersionId: null }).expect(200);
      expect((await http().get(base).set('Cookie', coach).expect(200)).body).toMatchObject({ formReady: false, councilReady: true });
      await http().post(base).set('Cookie', coach).send(ask).expect(400);
      await http().put(`/admin/programs/${OPEN_PROGRAM}/evaluations/form`).set('Cookie', coach).send({ formVersionId: choice.latest.versionId }).expect(403);
      const wrong = (await prisma.client.formVersion.findFirstOrThrow({ where: { template: { purpose: 'council' } } })).id;
      await http().put(`/admin/programs/${OPEN_PROGRAM}/evaluations/form`).set('Cookie', admin).send({ formVersionId: wrong }).expect(400);
      expect((await http().put(`/admin/programs/${OPEN_PROGRAM}/evaluations/form`).set('Cookie', admin).send({ formVersionId: choice.latest.versionId }).expect(200)).body.form).toMatchObject({ versionId: choice.latest.versionId });

      // A milestone the company achieved can be sent once.
      let road = (await http().get(`/coach/monitoring/${companyId}`).set('Cookie', coach).expect(200)).body;
      const edit = async (change: object) => {
        road = (await http().post(`/coach/monitoring/${companyId}/roadmap`).set('Cookie', coach).send({ version: road.roadmap?.updatedAt ?? '', change }).expect(200)).body;
      };
      if (!road.roadmap) await edit({ op: 'start' });
      if (!road.roadmap.phases.length) await edit({ op: 'phase.add', title: 'ورود به بازار', description: '', deliverables: [], startsOn: '', endsOn: '' });
      await edit({ op: 'milestone.add', phaseId: road.roadmap.phases[0].id, title: 'نخستین محموله‌ی صادراتی', dueOn: null });
      const milestone = road.roadmap.phases[0].milestones.find((m: { title: string }) => m.title === 'نخستین محموله‌ی صادراتی');
      await http().post(base).set('Cookie', coach).send({ ...ask, milestoneId: milestone.id }).expect(400);
      await edit({ op: 'milestone.achieved', milestoneId: milestone.id, achieved: true });
      const cv = (await http().get(base).set('Cookie', coach).expect(200)).body;
      expect(cv).toMatchObject({ formReady: true, councilReady: true });
      expect(cv.milestones.map((m: { id: string }) => m.id)).toContain(milestone.id);
      await http().post(base).set('Cookie', coach).send({ ...ask, summary: 'کوتاه' }).expect(400);
      await http().post(base).set('Cookie', company).send(ask).expect(403);
      const { id } = (await http().post(base).set('Cookie', coach).send({ ...ask, milestoneId: milestone.id }).expect(201)).body;
      await http().post(base).set('Cookie', coach).send({ ...ask, milestoneId: milestone.id }).expect(400);
      expect((await http().get(base).set('Cookie', coach).expect(200)).body.milestones.map((m: { id: string }) => m.id)).not.toContain(milestone.id);

      // The council queue and file.
      const todo = (await http().get('/council/projects').set('Cookie', first).expect(200)).body;
      expect(todo.rows.find((r: { id: string }) => r.id === id)).toMatchObject({ status: 'open', you: 'not_started', submitted: 0, members: 2, milestone: { title: 'نخستین محموله‌ی صادراتی' } });
      await http().get('/council/projects').set('Cookie', coach).expect(403);
      await http().get('/council/projects').set('Cookie', company).expect(403);
      await http().get(`/council/projects/${id}`).set('Cookie', mentor).expect(403);
      const file = (await http().get(`/council/projects/${id}`).set('Cookie', first).expect(200)).body;
      expect(file).toMatchObject({ canReview: true, myReview: null, result: null, individual: [], summary: ask.summary, note: ask.note, form: { definition: expect.any(Object) } });
      expect(file.roadmap.length).toBeGreaterThan(0);

      const review = async (cookie: string, answers: Record<string, number | string>, comment: string, on = id) => {
        const { id: rid } = (await http().post(`/council/projects/${on}/review`).set('Cookie', cookie).expect(201)).body;
        const r = (await http().get(`/council/projects/reviews/${rid}`).set('Cookie', cookie).expect(200)).body;
        const saved = (await http().put(`/council/projects/reviews/${rid}`).set('Cookie', cookie).send({ answers, comment, expectedUpdatedAt: r.updatedAt }).expect(200)).body;
        return { rid: rid as string, saved };
      };
      const one = await review(first, { peresult: 5, pequality: 4 }, 'کوتاه');
      await http().post(`/council/projects/reviews/${one.rid}/submit`).set('Cookie', first).send({ expectedUpdatedAt: one.saved.updatedAt }).expect(400);
      const fixed = (await http().put(`/council/projects/reviews/${one.rid}`).set('Cookie', first).send({ answers: { peresult: 5, pequality: 4, petime: 3, peteam: 4 }, comment: 'نتیجه خوب بود و تحویل‌ها کامل.', expectedUpdatedAt: one.saved.updatedAt }).expect(200)).body;
      await http().post(`/council/projects/reviews/${one.rid}/submit`).set('Cookie', first).send({ expectedUpdatedAt: fixed.updatedAt }).expect(204);
      // Independence: the other member reads neither the review nor its score.
      await http().get(`/council/projects/reviews/${one.rid}`).set('Cookie', second).expect(404);
      const mid = (await http().get(`/council/projects/${id}`).set('Cookie', second).expect(200)).body;
      expect(mid.memberProgress.every((m: { score: number | null }) => m.score === null)).toBe(true);
      expect(mid.individual).toEqual([]);
      // Once a member submitted, the coach can no longer cancel.
      const coachFile = (await http().get(`${base}/${id}`).set('Cookie', coach).expect(200)).body;
      expect(coachFile).toMatchObject({ canCancel: false, canReview: false });
      await http().post(`${base}/${id}/cancel`).set('Cookie', coach).send({ reason: 'دیگر لازم نیست.', expectedUpdatedAt: coachFile.updatedAt }).expect(409);

      const two = await review(second, { peresult: 3, pequality: 4, petime: 5, peteam: 2 }, 'تحویل‌ها خوب بود اما زمان‌بندی جای کار دارد.');
      await http().post(`/council/projects/reviews/${two.rid}/submit`).set('Cookie', second).send({ expectedUpdatedAt: two.saved.updatedAt }).expect(204);

      // Result: per-criterion averages and the weighted score on them: (4×2 + 4×2 + 4 + 3) / 6 = 3.83.
      const done = (await http().get(`/council/projects/${id}`).set('Cookie', first).expect(200)).body;
      expect(done).toMatchObject({ status: 'completed', canReview: false, result: { score: 3.83, memberCount: 2, closedEarly: false } });
      expect(done.result.criteria.find((c: { id: string }) => c.id === 'peresult').average).toBe(4);
      expect(done.individual).toHaveLength(2);
      expect((await http().get('/council/projects').query({ filter: 'done' }).set('Cookie', first).expect(200)).body.rows.map((r: { id: string }) => r.id)).toContain(id);
      expect((await http().get(`${base}/${id}`).set('Cookie', coach).expect(200)).body.result.score).toBe(3.83);
      expect((await http().get(`/admin/programs/${OPEN_PROGRAM}/evaluations/${id}`).set('Cookie', admin).expect(200)).body.individual).toHaveLength(2);

      // A second request: cancelled by the coach before any review, then history shows only completed ones.
      const { id: id2 } = (await http().post(base).set('Cookie', coach).send({ ...ask, title: 'بازاریابی دیجیتال' }).expect(201)).body;
      const f2 = (await http().get(`${base}/${id2}`).set('Cookie', coach).expect(200)).body;
      expect(f2.canCancel).toBe(true);
      expect(f2.history.map((h: { id: string }) => h.id)).toEqual([id]);
      await http().post(`${base}/${id2}/cancel`).set('Cookie', coach).send({ reason: 'دیگر لازم نیست.', expectedUpdatedAt: f2.updatedAt }).expect(204);
      await http().post(`/council/projects/${id2}/review`).set('Cookie', first).expect(400);

      // A third: the admin closes it with one review when a member cannot take part.
      const { id: id3 } = (await http().post(base).set('Cookie', coach).send({ ...ask, title: 'مشارکت در نمایشگاه' }).expect(201)).body;
      const three = await review(first, { peresult: 4, pequality: 4, petime: 4, peteam: 4 }, 'همه‌چیز در حد انتظار بود.', id3);
      let a3 = (await http().get(`/admin/programs/${OPEN_PROGRAM}/evaluations/${id3}`).set('Cookie', admin).expect(200)).body;
      expect(a3.canClose).toBe(false);
      await http().post(`/council/projects/reviews/${three.rid}/submit`).set('Cookie', first).send({ expectedUpdatedAt: three.saved.updatedAt }).expect(204);
      a3 = (await http().get(`/admin/programs/${OPEN_PROGRAM}/evaluations/${id3}`).set('Cookie', admin).expect(200)).body;
      expect(a3).toMatchObject({ canClose: true, canCancel: false });
      await http().post(`/admin/programs/${OPEN_PROGRAM}/evaluations/${id3}/close`).set('Cookie', coach).send({ reason: 'عضو دوم در سفر است.', expectedUpdatedAt: a3.updatedAt }).expect(403);
      await http().post(`/admin/programs/${OPEN_PROGRAM}/evaluations/${id3}/close`).set('Cookie', admin).send({ reason: 'عضو دوم در سفر است.', expectedUpdatedAt: a3.updatedAt }).expect(204);
      expect((await http().get(`/admin/programs/${OPEN_PROGRAM}/evaluations/${id3}`).set('Cookie', admin).expect(200)).body.result).toMatchObject({ score: 4, memberCount: 1, closedEarly: true });

      // The company sees none of it.
      const perf = (await http().get('/workspace/company/performance').set('Cookie', company).expect(200)).body;
      expect(JSON.stringify(perf)).not.toMatch(/ورود به بازار امارات|3\.83|کیفیت تحویل/);
      await http().get(base).set('Cookie', company).expect(403);
      expect(await prisma.client.auditLog.count({ where: { action: 'project_evaluation.result_computed', entityId: companyId } })).toBe(2);
    });

    it('issues and corrective actions (P-55): the coach records problems with actions and follows them up; indicators come from program data; the company sees none of it', async () => {
      const coach = await signIn('09000000011');
      const mentor = await signIn('09000000012');
      const { cookie: company, companyId } = await accepted();
      const other = await accepted();
      const base = `/coach/monitoring/${companyId}/issues`;
      const coachId = (await prisma.client.user.findUniqueOrThrow({ where: { mobile: '09000000011' } })).id;

      const empty = (await http().get(base).set('Cookie', coach).expect(200)).body;
      expect(empty).toMatchObject({ editable: true, graduated: false, issues: [], indicators: { openIssues: 0, highIssues: 0 } });
      expect(empty.people.team.map((p: { id: string }) => p.id)).toContain(coachId);
      const memberId = empty.people.company[0].id;
      await http().get(base).set('Cookie', company).expect(403);
      await http().get(base).set('Cookie', mentor).expect(403);

      const yesterday = tehranYmd(new Date(Date.now() - 86_400_000));
      const body = { kind: 'delay', severity: 'high', title: 'تأخیر در گرفتن مجوز صادرات', description: 'مجوز بهداشت هنوز صادر نشده است.', actions: [{ title: 'پیگیری از اداره‌ی بهداشت', owner: 'company', ownerUserId: memberId, dueOn: yesterday }, { title: 'معرفی کارگزار', owner: 'team', ownerUserId: coachId }] };
      await http().post(base).set('Cookie', coach).send({ ...body, kind: 'unknown' }).expect(400);
      await http().post(base).set('Cookie', coach).send({ ...body, actions: [{ ...body.actions[0], ownerUserId: coachId }] }).expect(400);
      // Someone from another company cannot be named responsible.
      const otherMember = (await http().get(`/coach/monitoring/${other.companyId}/issues`).set('Cookie', coach).expect(200)).body.people.company[0].id;
      await http().post(base).set('Cookie', coach).send({ ...body, actions: [{ ...body.actions[0], ownerUserId: otherMember }] }).expect(400);
      const { id } = (await http().post(base).set('Cookie', coach).send(body).expect(201)).body;

      // Admins see every company's issues read-only (P-66); finance admins and companies do not.
      const admin = await signIn('09000000021');
      const all = (await http().get('/admin/issues').query({ severity: 'high', overdue: '1' }).set('Cookie', admin).expect(200)).body;
      const row = all.rows.find((r: { id: string }) => r.id === id);
      expect(row).toMatchObject({ company: { id: companyId }, status: 'open', severity: 'high' });
      expect(all.counts.open).toBeGreaterThanOrEqual(1);
      expect(all.counts.overdueActions).toBeGreaterThanOrEqual(1);
      const byName = (await http().get('/admin/issues').query({ q: row.company.name }).set('Cookie', admin).expect(200)).body;
      expect(byName.rows.map((r: { id: string }) => r.id)).toContain(id);
      expect((await http().get('/admin/issues').query({ status: 'resolved' }).set('Cookie', admin).expect(200)).body.rows.map((r: { id: string }) => r.id)).not.toContain(id);
      await http().get('/admin/issues').set('Cookie', await signIn('09000000022')).expect(403);
      await http().get('/admin/issues').set('Cookie', company).expect(403);

      let v = (await http().get(base).set('Cookie', coach).expect(200)).body;
      const issue = v.issues[0];
      expect(issue).toMatchObject({ id, status: 'open', severity: 'high', kind: 'delay', createdBy: { id: coachId } });
      expect(issue.actions).toMatchObject([{ owner: 'company', ownerUser: { id: memberId }, overdue: true, status: 'open' }, { owner: 'team', overdue: false }]);
      expect(v.indicators).toMatchObject({ openIssues: 1, highIssues: 1 });
      expect(v.indicators.delayed).toBeGreaterThanOrEqual(1);
      expect((await http().get('/coach/monitoring').set('Cookie', coach).expect(200)).body.rows.find((r: { companyId: string }) => r.companyId === companyId).openIssues).toBe(1);

      // Follow-up: done, a new action, edit with version check, resolve, reopen.
      await http().post(`${base}/${id}/actions/${issue.actions[0].id}`).set('Cookie', coach).send({ status: 'done' }).expect(204);
      await http().post(`${base}/${id}/actions`).set('Cookie', coach).send({ title: 'درخواست مجدد مجوز', owner: 'company', ownerUserId: null, dueOn: null }).expect(204);
      v = (await http().get(base).set('Cookie', coach).expect(200)).body;
      expect(v.issues[0].actions).toHaveLength(3);
      expect(v.issues[0].actions[0]).toMatchObject({ status: 'done', overdue: false, by: { id: coachId } });
      await http().put(`${base}/${id}`).set('Cookie', coach).send({ ...body, severity: 'medium', expectedUpdatedAt: new Date(0).toISOString() }).expect(409);
      await http().put(`${base}/${id}`).set('Cookie', coach).send({ ...body, severity: 'medium', expectedUpdatedAt: v.issues[0].updatedAt }).expect(204);
      v = (await http().get(base).set('Cookie', coach).expect(200)).body;
      await http().post(`${base}/${id}/resolve`).set('Cookie', coach).send({ resolution: 'کو', expectedUpdatedAt: v.issues[0].updatedAt }).expect(400);
      await http().post(`${base}/${id}/resolve`).set('Cookie', coach).send({ resolution: 'مجوز صادر شد و محموله آماده‌ی ارسال است.', expectedUpdatedAt: v.issues[0].updatedAt }).expect(204);
      v = (await http().get(base).set('Cookie', coach).expect(200)).body;
      expect(v.issues[0]).toMatchObject({ status: 'resolved', severity: 'medium', resolvedBy: { id: coachId } });
      expect(v.indicators.openIssues).toBe(0);
      await http().post(`${base}/${id}/actions`).set('Cookie', coach).send({ title: 'اقدام دیر', owner: 'team' }).expect(400);
      await http().post(`${base}/${id}/reopen`).set('Cookie', coach).send({ expectedUpdatedAt: v.issues[0].updatedAt }).expect(204);
      expect((await http().get(base).set('Cookie', coach).expect(200)).body.issues[0]).toMatchObject({ status: 'open', resolution: null });
      // An issue of this company is not reachable through another company.
      await http().post(`/coach/monitoring/${other.companyId}/issues/${id}/resolve`).set('Cookie', coach).send({ resolution: 'نباید ممکن باشد.', expectedUpdatedAt: new Date().toISOString() }).expect(404);

      // The company sees nothing of it.
      for (const url of ['/workspace/company/performance', '/workspace/company/dashboard', '/workspace/company/tasks']) {
        const res = await http().get(url).set('Cookie', company);
        expect(JSON.stringify(res.body)).not.toMatch(/تأخیر در گرفتن مجوز|پیگیری از اداره‌ی بهداشت/);
      }
      expect(await prisma.client.auditLog.count({ where: { action: { startsWith: 'issue.' }, entityId: companyId } })).toBe(4);
    });

    it('meeting records (P-52): coach writes and shares minutes, company sees them without internal notes and closes its actions', async () => {
      const admin = await signIn('09000000021');
      const coach = await signIn('09000000011');
      const mentor = await signIn('09000000012');
      const { cookie: company, companyId } = await accepted();
      const other = await accepted();
      const types = (await http().get('/admin/calendar/types').set('Cookie', admin).expect(200)).body;
      const coaching = types.find((t: { key: string }) => t.key === 'coaching');
      const opts = (await http().get('/coach/calendar/options').set('Cookie', coach).expect(200)).body;
      const memberId = opts.people.find((p: { companyId: string | null }) => p.companyId === companyId).id;
      const coachId = (await prisma.client.user.findUniqueOrThrow({ where: { mobile: '09000000011' } })).id;
      const at = (day: string, hm: string) => zonedInstant(day, hm, 'Asia/Tehran').toISOString();
      const day = tehranYmd(new Date(Date.now() + 5 * 86_400_000));
      const ev = (await http().post('/coach/calendar/events').set('Cookie', coach).send({ title: 'جلسه‌ی کوچینگ صورت‌جلسه', typeId: coaching.id, startsAt: at(day, '09:00'), endsAt: at(day, '10:00'), programId: OPEN_PROGRAM, companyId, participantIds: [memberId] }).expect(201)).body;
      const body = { summary: 'بازار امارات بررسی شد و برنامه‌ی نمایشگاه مرور شد.', decisions: 'شرکت در نمایشگاه دبی.', internalNotes: 'تیم مالی شرکت ضعیف است.', actions: [{ title: 'ارسال کاتالوگ انگلیسی', owner: 'company', ownerUserId: memberId, dueOn: tehranYmd(new Date(Date.now() - 86_400_000)) }, { title: 'معرفی کارگزار گمرکی', owner: 'team', ownerUserId: coachId }], share: false, version: null };

      // Not before the meeting starts.
      expect((await http().get(`/coach/calendar/events/${ev.id}/record`).set('Cookie', coach).expect(200)).body).toMatchObject({ record: null, canRecord: false });
      await http().put(`/coach/calendar/events/${ev.id}/record`).set('Cookie', coach).send(body).expect(400);
      await prisma.client.calendarEvent.update({ where: { id: ev.id }, data: { startsAt: new Date(Date.now() - 2 * 3_600_000), endsAt: new Date(Date.now() - 3_600_000) } });
      const ready = (await http().get(`/coach/calendar/events/${ev.id}/record`).set('Cookie', coach).expect(200)).body;
      expect(ready.canRecord).toBe(true);
      expect(ready.owners.company.map((p: { id: string }) => p.id)).toContain(memberId);
      expect((await http().get('/coach/calendar/records').set('Cookie', coach).expect(200)).body.pending.map((p: { id: string }) => p.id)).toContain(ev.id);

      // Draft: staff only; mentors and other companies cannot write or read it.
      await http().put(`/coach/calendar/events/${ev.id}/record`).set('Cookie', coach).send({ ...body, actions: [{ ...body.actions[0], ownerUserId: coachId, owner: 'company' }] }).expect(400);
      await http().put(`/mentor/calendar/events/${ev.id}/record`).set('Cookie', mentor).send(body).expect(404);
      await http().put(`/workspace/company/calendar/events/${ev.id}/record`).set('Cookie', company).send(body).expect(403);
      const draft = (await http().put(`/coach/calendar/events/${ev.id}/record`).set('Cookie', coach).send(body).expect(200)).body.record;
      expect(draft).toMatchObject({ shared: false, version: 1, internalNotes: 'تیم مالی شرکت ضعیف است.' });
      expect((await http().get(`/workspace/company/calendar/events/${ev.id}/record`).set('Cookie', company).expect(200)).body.record).toBeNull();
      await http().put(`/coach/calendar/events/${ev.id}/record`).set('Cookie', coach).send({ ...body, version: 7 }).expect(409);

      // Shared: the company sees summary, decisions and actions, never internal notes or staff names.
      const shared = (await http().put(`/coach/calendar/events/${ev.id}/record`).set('Cookie', coach).send({ ...body, version: 1, share: true, actions: draft.actions.map((a: { id: string; title: string; owner: string; ownerUser: { id: string } | null; dueOn: string | null }) => ({ id: a.id, title: a.title, owner: a.owner, ownerUserId: a.ownerUser?.id ?? null, dueOn: a.dueOn })) }).expect(200)).body.record;
      expect(shared).toMatchObject({ shared: true, version: 2 });
      const seen = (await http().get(`/workspace/company/calendar/events/${ev.id}/record`).set('Cookie', company).expect(200)).body;
      expect(seen.record).toMatchObject({ summary: body.summary, decisions: body.decisions, internalNotes: '', author: 'تیم شتاب‌دهنده' });
      const mine = seen.record.actions.find((a: { owner: string }) => a.owner === 'company');
      const theirs = seen.record.actions.find((a: { owner: string }) => a.owner === 'team');
      expect(mine).toMatchObject({ overdue: true, canToggle: true });
      expect(theirs.canToggle).toBe(false);
      expect((await http().get(`/workspace/company/calendar/events/${ev.id}/record`).set('Cookie', other.cookie).expect(404)));
      const list = (await http().get('/workspace/company/calendar/records').set('Cookie', company).expect(200)).body;
      expect(list.records.map((r: { event: { id: string } }) => r.event.id)).toContain(ev.id);
      expect(list.pending).toEqual([]);

      // The company closes its own action, not the team's; removing a shared action keeps it as cancelled.
      await http().post(`/workspace/company/calendar/events/${ev.id}/record/actions/${theirs.id}`).set('Cookie', company).send({ done: true }).expect(403);
      const done = (await http().post(`/workspace/company/calendar/events/${ev.id}/record/actions/${mine.id}`).set('Cookie', company).send({ done: true }).expect(200)).body.record.actions.find((a: { id: string }) => a.id === mine.id);
      expect(done).toMatchObject({ status: 'done', overdue: false, doneBy: expect.any(String) });
      const trimmed = (await http().put(`/coach/calendar/events/${ev.id}/record`).set('Cookie', coach).send({ ...body, version: 2, actions: [{ id: mine.id, title: mine.title, owner: 'company', ownerUserId: memberId, dueOn: mine.dueOn }] }).expect(200)).body.record;
      expect(trimmed.actions.find((a: { id: string }) => a.id === theirs.id)?.status).toBe('cancelled');
      expect((await http().get(`/workspace/company/calendar/events/${ev.id}/record`).set('Cookie', company).expect(200)).body.record.actions).toHaveLength(1);
      expect(await prisma.client.meetingAction.count({ where: { id: theirs.id } })).toBe(1);
      expect(await prisma.client.auditLog.count({ where: { entityType: 'meeting_record' } })).toBeGreaterThanOrEqual(3);
    });

    it('coach information and conversations (P-51): company asks, coach answers and resolves, history stays', async () => {
      const coach = await signIn('09000000011');
      const mentor = await signIn('09000000012');
      const { cookie: company, companyId } = await accepted();
      const applicant = await appliedCompany();

      // Coach profile reuses the professional profile; the company sees its coaches with it.
      await http().put('/coach/conversations/profile').set('Cookie', coach).send({ headline: 'کوچ صادرات و توسعه‌ی بازار', expertise: ['برنامه‌ریزی صادرات'] }).expect(200);
      const view = (await http().get('/workspace/company/coach').set('Cookie', company).expect(200)).body;
      expect(view.canWrite).toBe(true);
      expect(view.coaches).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'کوچ آزمایشی', profile: expect.objectContaining({ headline: 'کوچ صادرات و توسعه‌ی بازار' }) })]));
      expect((await http().get('/workspace/company/coach').set('Cookie', applicant.cookie).expect(200)).body.canWrite).toBe(false);
      await http().post('/workspace/company/coach/conversations').set('Cookie', applicant.cookie).send({ subject: 'سؤال', body: 'سؤالی دارم.' }).expect(403);

      // Company starts; the coach team sees it waiting; mentors have no access.
      const c = (await http().post('/workspace/company/coach/conversations').set('Cookie', company).send({ subject: 'مدارک گواهی مبدأ', body: 'برای گواهی مبدأ چه مدارکی لازم است؟' }).expect(201)).body;
      expect(c).toMatchObject({ status: 'open', awaitingCoach: true, canPost: true, canResolve: false, thread: [expect.objectContaining({ side: 'company' })] });
      const waiting = (await http().get('/coach/conversations?filter=awaiting').set('Cookie', coach).expect(200)).body;
      expect(waiting.map((r: { id: string }) => r.id)).toContain(c.id);
      expect((await http().get('/coach/conversations/awaiting').set('Cookie', coach).expect(200)).body.count).toBeGreaterThanOrEqual(1);
      await http().get(`/coach/conversations/${c.id}`).set('Cookie', mentor).expect(403);

      // Coach answers and resolves; a new company message reopens it.
      const answered = (await http().post(`/coach/conversations/${c.id}/messages`).set('Cookie', coach).send({ body: 'فاکتور، پروانه‌ی بهره‌برداری و کارت بازرگانی.' }).expect(200)).body;
      expect(answered).toMatchObject({ awaitingCoach: false, canResolve: true });
      const resolved = (await http().post(`/coach/conversations/${c.id}/status`).set('Cookie', coach).send({ resolved: true }).expect(200)).body;
      expect(resolved.status).toBe('resolved');
      await http().post(`/coach/conversations/${c.id}/status`).set('Cookie', coach).send({ resolved: true }).expect(409);
      const reopened = (await http().post(`/workspace/company/coach/conversations/${c.id}/messages`).set('Cookie', company).send({ body: 'کارت بازرگانی هنوز صادر نشده؛ چه کنیم؟' }).expect(200)).body;
      expect(reopened).toMatchObject({ status: 'open', awaitingCoach: true, messages: 3 });

      // Coach starts a conversation with one participant; other companies cannot read it.
      const fromCoach = (await http().post('/coach/conversations').set('Cookie', coach).send({ companyId, subject: 'گزارش ماهانه', body: 'لطفاً گزارش این ماه را تا پنج‌شنبه بفرستید.' }).expect(201)).body;
      expect(fromCoach).toMatchObject({ startedBy: 'coach', awaitingCoach: false });
      await http().get(`/workspace/company/coach/conversations/${fromCoach.id}`).set('Cookie', applicant.cookie).expect(404);
      await http().post('/coach/conversations').set('Cookie', coach).send({ companyId: '00000000-0000-4000-8000-000000000099', subject: 'متقاضی', body: 'این نباید ساخته شود.' }).expect(404);
      expect(await prisma.client.auditLog.count({ where: { entityType: 'coach_conversation', entityId: c.id } })).toBe(4);
    });

    it('partner directory (P-50): categories, published partners per program, logos and introduction requests', async () => {
      const admin = await signIn('09000000021');
      const finance = await signIn('09000000022');
      const { cookie: company } = await accepted();
      const applicant = await appliedCompany();
      const programId = (await prisma.client.enrollment.findFirstOrThrow({ where: { level: 'accepted', subStatus: 'active' }, orderBy: { updatedAt: 'desc' } })).programId;

      // Categories start from the spec list and are configurable; names stay unique.
      let view = (await http().get('/admin/partners').set('Cookie', admin).expect(200)).body;
      expect(view.categories.length).toBeGreaterThanOrEqual(10);
      await http().get('/admin/partners').set('Cookie', finance).expect(403);
      const cats = (await http().post('/admin/partners/categories').set('Cookie', admin).send({ name: `گواهی حلال ${Date.now()}` }).expect(201)).body;
      const halal = cats[cats.length - 1];
      await http().post('/admin/partners/categories').set('Cookie', admin).send({ name: halal.name }).expect(409);
      const logistics = view.categories[2].id;

      // A partner needs a contact way to be published; drafts and other programs' partners stay hidden.
      const base = { name: `[آزمایشی] شرکت حمل نمونه ${Date.now()}`, summary: 'حمل دریایی و هوایی محموله‌های صادراتی به خلیج فارس.', categoryIds: [logistics, halal.id], services: 'حمل دریایی FCL و LCL، حمل هوایی، بیمه‌ی باربری و ترخیص در مقصد.', countries: ['امارات', 'عمان'], status: 'published' };
      await http().post('/admin/partners').set('Cookie', admin).send(base).expect(400);
      const created = (await http().post('/admin/partners').set('Cookie', admin).send({ ...base, phone: '031-12345678', website: 'https://example.com', benefits: 'ده درصد تخفیف حمل برای شرکت‌های رادار.', programIds: [programId] }).expect(201)).body;
      expect(created).toMatchObject({ status: 'published', version: 1, canManage: true });
      const draft = (await http().post('/admin/partners').set('Cookie', admin).send({ ...base, name: `[آزمایشی] بانک پیش‌نویس ${Date.now()}`, status: 'draft' }).expect(201)).body;
      await http().put(`/admin/partners/${created.id}`).set('Cookie', admin).send({ ...base, phone: '031-12345678', programIds: [programId], version: 9 }).expect(409);

      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
      await http().post(`/admin/partners/${created.id}/logo?name=logo.pdf`).set('Cookie', admin).set('Content-Type', 'application/octet-stream').send(Buffer.from('%PDF-1.4\n%%EOF\n')).expect(400);
      const withLogo = (await http().post(`/admin/partners/${created.id}/logo?name=logo.png`).set('Cookie', admin).set('Content-Type', 'application/octet-stream').send(png).expect(200)).body;
      expect(withLogo.hasLogo).toBe(true);

      const dir = (await http().get('/workspace/company/partners').set('Cookie', company).expect(200)).body;
      expect(dir.canBrowse).toBe(true);
      expect(dir.partners.map((p: { id: string }) => p.id)).toContain(created.id);
      expect(dir.partners.map((p: { id: string }) => p.id)).not.toContain(draft.id);
      const byCountry = (await http().get(`/workspace/company/partners?country=${encodeURIComponent('عمان')}&q=${encodeURIComponent('هوایی')}`).set('Cookie', company).expect(200)).body;
      expect(byCountry.partners.map((p: { id: string }) => p.id)).toContain(created.id);
      const none = (await http().get(`/workspace/company/partners?category=${logistics}&q=zzzz`).set('Cookie', company).expect(200)).body;
      expect(none.partners).toHaveLength(0);
      await http().get(`/workspace/company/partners/${draft.id}`).set('Cookie', company).expect(404);
      await http().get(`/workspace/company/partners/${created.id}/logo`).set('Cookie', company).expect(200);
      const shown = (await http().get(`/workspace/company/partners/${created.id}`).set('Cookie', company).expect(200)).body;
      expect(shown).toMatchObject({ phone: '031-12345678', benefitsText: 'ده درصد تخفیف حمل برای شرکت‌های رادار.' });

      // Applicants have no directory and cannot request.
      expect((await http().get('/workspace/company/partners').set('Cookie', applicant.cookie).expect(200)).body).toMatchObject({ canBrowse: false, partners: [] });
      await http().post('/workspace/company/partners/requests').set('Cookie', applicant.cookie).send({ partnerId: created.id, kind: 'introduction', need: 'برای حمل محموله‌ی زعفران به دبی معرفی می‌خواهیم.' }).expect(403);

      // Request → team coordinates (internal note hidden from the company) → introduced; one open request per partner.
      const req = (await http().post('/workspace/company/partners/requests').set('Cookie', company).send({ partnerId: created.id, kind: 'introduction', need: 'برای حمل محموله‌ی زعفران به دبی معرفی می‌خواهیم.' }).expect(201)).body;
      expect(req).toMatchObject({ status: 'submitted', canUpdate: false, history: [expect.objectContaining({ status: 'submitted' })] });
      await http().post('/workspace/company/partners/requests').set('Cookie', company).send({ partnerId: created.id, kind: 'contact', need: 'درخواست دوم برای همان شریک.' }).expect(409);
      await http().post(`/workspace/company/partners/requests/${req.id}`).set('Cookie', company).send({ status: 'closed', version: 1 }).expect(404);
      const open = (await http().get('/admin/partners/requests?status=open').set('Cookie', admin).expect(200)).body;
      expect(open.map((r: { id: string }) => r.id)).toContain(req.id);
      await http().post(`/admin/partners/requests/${req.id}`).set('Cookie', admin).send({ status: 'introduced', message: '', version: 1 }).expect(400);
      const moving = (await http().post(`/admin/partners/requests/${req.id}`).set('Cookie', admin).send({ status: 'in_progress', message: 'با شریک تماس گرفتیم.', note: 'رابط شریک تا پنج‌شنبه مرخصی است.', version: 1 }).expect(200)).body;
      expect(moving.history.at(-1)).toMatchObject({ status: 'in_progress', note: 'رابط شریک تا پنج‌شنبه مرخصی است.' });
      await http().post(`/admin/partners/requests/${req.id}`).set('Cookie', admin).send({ status: 'introduced', message: 'ایمیل معرفی برای هر دو طرف فرستاده شد.', version: 2 }).expect(200);
      const seen = (await http().get(`/workspace/company/partners/requests/${req.id}`).set('Cookie', company).expect(200)).body;
      expect(seen.status).toBe('introduced');
      expect(JSON.stringify(seen)).not.toContain('مرخصی');
      expect(seen.history.at(-1)).toMatchObject({ by: 'تیم شتاب‌دهنده', message: 'ایمیل معرفی برای هر دو طرف فرستاده شد.' });
      await http().post(`/admin/partners/requests/${req.id}`).set('Cookie', admin).send({ status: 'closed', message: 'بستن.', version: 3 }).expect(409);

      // Archived partners leave the directory; nothing is deleted.
      await http().put(`/admin/partners/${created.id}`).set('Cookie', admin).send({ ...base, phone: '031-12345678', programIds: [programId], status: 'archived', version: withLogo.version }).expect(200);
      await http().get(`/workspace/company/partners/${created.id}`).set('Cookie', company).expect(404);
      expect(await prisma.client.auditLog.count({ where: { entityType: 'partner', entityId: created.id } })).toBeGreaterThanOrEqual(3);
    });
  });

  describe('admission decisions (P-41)', () => {
    const base = `/admin/programs/${OPEN_PROGRAM}/applicants`;
    const msg = 'با سپاس از شرکت شما؛ نتیجه‌ی پذیرش [آزمایشی] اعلام می‌شود.';

    it('a held applicant continues or is rejected by the admin; rejection reaches the company', async () => {
      const admin = await signIn('09000000021');
      const coach = await signIn('09000000011');
      const one = await appliedCompany();
      const two = await appliedCompany();
      for (const a of [one, two]) await evaluate(coach, '/coach/admission', a.applicationId, 'cv_review', { cvexp: 2, cvexport: 2, cvdocs: 2 }, 'رزومه هنوز کامل نیست.');
      const list = (await http().get(base).query({ filter: 'action' }).set('Cookie', admin).expect(200)).body;
      expect(list.rows.find((r: { applicationId: string }) => r.applicationId === one.applicationId)).toMatchObject({ standing: 'held', stage: { kind: 'cv_review' } });
      const detail = (await http().get(`${base}/${one.applicationId}`).set('Cookie', admin).expect(200)).body;
      expect(detail).toMatchObject({ next: 'held', held: { stage: 'cv_review', score: 2, passScore: 3 }, canManage: true });
      // Only programs.manage decides; a reject needs a message to the company.
      await http().post(`${base}/${one.applicationId}/held`).set('Cookie', coach).send({ action: 'advance', note: 'ادامه بدهد.' }).expect(403);
      await http().post(`${base}/${one.applicationId}/held`).set('Cookie', admin).send({ action: 'reject', note: 'زیر حد نصاب.' }).expect(400);

      const advanced = (await http().post(`${base}/${one.applicationId}/held`).set('Cookie', admin).send({ action: 'advance', note: 'سابقه‌ی صادرات غیرمستقیم دارد؛ ادامه بدهد.' }).expect(200)).body;
      expect(advanced.standing).toBe('in_progress');
      expect(advanced.stages.map((s: Stage) => s.state).slice(0, 3)).toEqual(['done', 'done', 'current']);
      expect(advanced.heldDecisions[0]).toMatchObject({ stage: 'cv_review', action: 'advance' });
      await http().post(`${base}/${one.applicationId}/held`).set('Cookie', admin).send({ action: 'reject', note: 'دوباره.', message: msg }).expect(400);
      // The coach can now run the next stage.
      await evaluate(coach, '/coach/admission', one.applicationId, 'initial_interview', { ivteam: 4, ivplan: 4 }, 'مصاحبه‌ی خوبی بود.');

      const rejected = (await http().post(`${base}/${two.applicationId}/held`).set('Cookie', admin).send({ action: 'reject', note: 'مدارک ناقص و بدون سابقه.', message: msg }).expect(200)).body;
      expect(rejected).toMatchObject({ standing: 'announced', decision: { outcome: 'rejected', basis: 'held_stage', stage: { kind: 'cv_review' } } });
      const dash = (await http().get('/workspace/company/dashboard').set('Cookie', two.cookie).expect(200)).body;
      expect(dash.position).toBe('registered');
      expect(dash.decision).toMatchObject({ outcome: 'rejected', message: msg, conditions: [] });
      const page = (await http().get('/workspace/company/application').set('Cookie', two.cookie).expect(200)).body;
      expect(page.current.decision).toMatchObject({ outcome: 'rejected' });
      expect(page.current.history[0].label).toBe('نتیجه‌ی پذیرش اعلام شد: پذیرفته نشد');
      expect(JSON.stringify(page)).not.toMatch(/مدارک ناقص|held_stage|"score"/);
      const enrollment = await prisma.client.enrollment.findFirst({ where: { companyId: dash.company.id, programId: OPEN_PROGRAM } });
      expect(enrollment).toMatchObject({ level: 'applicant', subStatus: 'rejected' });
    });

    it('the council outcome is announced as computed; acceptance makes the company a participant', async () => {
      const admin = await signIn('09000000021');
      const { cookie, applicationId } = await atCouncil();
      await councilEvaluate(await signIn('09000000014'), applicationId, { ccteam: 5, ccproduct: 5, ccmarket: 4, ccfit: 4 }, 'تیم و محصول آماده‌ی ورود به بازار است.');
      await http().post(`${base}/${applicationId}/announce`).set('Cookie', admin).send({ message: msg }).expect(400);
      const waiting = (await http().get(`${base}/${applicationId}`).set('Cookie', admin).expect(200)).body;
      expect(waiting).toMatchObject({ standing: 'council', next: 'close_council', council: { submitted: 1, result: null } });
      await councilEvaluate(await signIn('09000000015'), applicationId, { ccteam: 4, ccproduct: 5, ccmarket: 4, ccfit: 5 }, 'هر دو آماده‌اند.');
      const ready = (await http().get(`${base}/${applicationId}`).set('Cookie', admin).expect(200)).body;
      expect(ready).toMatchObject({ standing: 'ready', next: 'announce', pendingOutcome: 'accepted' });
      expect(ready.council.comments).toHaveLength(2);
      // The outcome is the council's: the admin cannot change it.
      await http().post(`${base}/${applicationId}/announce`).set('Cookie', admin).send({ outcome: 'rejected', message: msg }).expect(400);
      const done = (await http().post(`${base}/${applicationId}/announce`).set('Cookie', admin).send({ message: msg }).expect(200)).body;
      expect(done).toMatchObject({ standing: 'announced', next: 'none', decision: { outcome: 'accepted', basis: 'council', score: 4.58 } });
      await http().post(`${base}/${applicationId}/announce`).set('Cookie', admin).send({ message: msg }).expect(409);
      const dash = (await http().get('/workspace/company/dashboard').set('Cookie', cookie).expect(200)).body;
      expect(dash).toMatchObject({ position: 'participant', decision: { outcome: 'accepted' } });
      expect(dash.stages.every((s: { state: string }) => s.state === 'done')).toBe(true);
      const audit = await prisma.client.auditLog.findFirst({ where: { entityId: applicationId, action: 'admission.announced' } });
      expect(audit).toBeTruthy();
    });

    it('a conditional admission carries its conditions; an absent member does not block the council', async () => {
      const admin = await signIn('09000000021');
      const { cookie, applicationId } = await atCouncil();
      const second = await signIn('09000000015');
      await councilEvaluate(await signIn('09000000014'), applicationId, { ccteam: 4, ccproduct: 3, ccmarket: 3, ccfit: 3 }, 'با شرط گواهی استاندارد بپذیریم.');
      const { id: draftId } = (await http().post(`/council/admission/applications/${applicationId}/evaluation`).set('Cookie', second).expect(201)).body;
      const draft = (await http().get(`/council/admission/evaluations/${draftId}`).set('Cookie', second).expect(200)).body;
      const closed = (await http().post(`${base}/${applicationId}/close-council`).set('Cookie', admin).send({ note: 'عضو دوم در سفر است.' }).expect(200)).body;
      expect(closed).toMatchObject({ standing: 'ready', pendingOutcome: 'conditional', council: { result: { score: 3.33, memberCount: 1 } } });
      // The absent member's draft is frozen once the result exists.
      await http().put(`/council/admission/evaluations/${draftId}`).set('Cookie', second).send({ answers: { ccteam: 5 }, comment: 'دیر رسیدم ولی نظرم مثبت است.', expectedUpdatedAt: draft.updatedAt }).expect(400);
      await http().post(`${base}/${applicationId}/announce`).set('Cookie', admin).send({ message: msg }).expect(400);
      const conditions = [{ title: 'گواهی استاندارد بسته‌بندی', description: 'گواهی استاندارد بسته‌بندی صادراتی را بارگذاری کنید.', evidence: 'تصویر گواهی' }];
      const done = (await http().post(`${base}/${applicationId}/announce`).set('Cookie', admin).send({ message: msg, conditions }).expect(200)).body;
      expect(done.decision).toMatchObject({ outcome: 'conditional', conditions: [{ title: 'گواهی استاندارد بسته‌بندی', status: 'pending' }] });
      const dash = (await http().get('/workspace/company/dashboard').set('Cookie', cookie).expect(200)).body;
      expect(dash.position).toBe('applicant');
      expect(dash.steps.map((s: { key: string }) => s.key)).toEqual(['decision', 'conditions']);
      expect(dash.decision.conditions[0]).toMatchObject({ title: 'گواهی استاندارد بسته‌بندی', description: conditions[0]!.description, evidence: 'تصویر گواهی', status: 'pending', feedback: null, files: [] });
      expect(dash.decision.conditions[0]).not.toHaveProperty('reviewNote');
      expect(JSON.stringify(dash)).not.toMatch(/در سفر|3\.33|"score"/);
      const page = (await http().get('/workspace/company/application').set('Cookie', cookie).expect(200)).body;
      expect(page.current.stages.at(-1).state).toBe('done');

      // The company sends evidence; a coach asks for a correction, then verifies; the company becomes a participant.
      const coach = await signIn('09000000011');
      const condId = dash.decision.conditions[0].id;
      const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
      const file = (await http().post(`/workspace/company/conditions/${condId}/files`).query({ name: 'گواهی.pdf' }).set('Cookie', cookie).set('Content-Type', 'application/octet-stream').send(pdf).expect(201)).body;
      await http().post(`/workspace/company/conditions/${condId}`).set('Cookie', cookie).send({ response: 'کوتاه' }).expect(400);
      const sent = (await http().post(`/workspace/company/conditions/${condId}`).set('Cookie', cookie).send({ response: 'گواهی استاندارد بسته‌بندی را گرفتیم و پیوست کردیم.', fileIds: [file.id] }).expect(201)).body;
      expect(sent.current.decision.conditions[0]).toMatchObject({ status: 'submitted', files: [{ id: file.id }] });
      await http().post(`/workspace/company/conditions/${condId}`).set('Cookie', cookie).send({ response: 'دوباره می‌فرستیم برای اطمینان.' }).expect(409);
      const review = `/coach/admission/applications/${applicationId}/conditions/${condId}/review`;
      await http().post(review).set('Cookie', coach).send({ verdict: 'needs_changes' }).expect(400);
      const fix = (await http().post(review).set('Cookie', coach).send({ verdict: 'needs_changes', feedback: 'تاریخ اعتبار گواهی خوانا نیست؛ تصویر واضح‌تری بفرستید.', note: 'احتمالاً گواهی قدیمی است.' }).expect(200)).body;
      expect(fix.decision.conditions[0]).toMatchObject({ status: 'needs_changes', reviewNote: 'احتمالاً گواهی قدیمی است.' });
      const back = (await http().get('/workspace/company/application').set('Cookie', cookie).expect(200)).body;
      expect(back.current.decision.conditions[0]).toMatchObject({ status: 'needs_changes', feedback: 'تاریخ اعتبار گواهی خوانا نیست؛ تصویر واضح‌تری بفرستید.' });
      expect(JSON.stringify(back)).not.toMatch(/قدیمی است|reviewNote/);
      await http().post(`/workspace/company/conditions/${condId}`).set('Cookie', cookie).send({ response: 'تصویر واضح گواهی معتبر تا ۱۴۰۶ پیوست شد.', fileIds: [file.id] }).expect(201);
      await http().get(`/coach/companies/${dash.company.id}/files/${file.id}`).set('Cookie', coach).expect(200);
      await http().get(`${base}/${applicationId}/files/${file.id}`).set('Cookie', admin).expect(200);
      const met = (await http().post(review).set('Cookie', coach).send({ verdict: 'met' }).expect(200)).body;
      expect(met.decision).toMatchObject({ conditionsMetAt: expect.any(String), conditions: [{ status: 'met' }] });
      const final = (await http().get('/workspace/company/dashboard').set('Cookie', cookie).expect(200)).body;
      expect(final.position).toBe('participant');
      expect(final.history[0].label).toBe('شرط‌های پذیرش تأیید شد');
    });
  });

  it('follow-up requests reach the company, which answers once; coaches close them (§3.3 B.3)', async () => {
    const coach = await signIn('09000000011');
    const { cookie, applicationId } = await appliedCompany();
    await http().post(`/coach/admission/applications/${applicationId}/requests`).set('Cookie', coach).send({ body: 'کوتاه' }).expect(400);
    const view = (await http().post(`/coach/admission/applications/${applicationId}/requests`).set('Cookie', coach).send({ body: 'لطفاً گواهی ثبت شرکت را بارگذاری کنید.' }).expect(201)).body;
    const req = view.requests[0];
    expect(req).toMatchObject({ status: 'open', reply: null });
    const dash = (await http().get('/workspace/company/dashboard').set('Cookie', cookie).expect(200)).body;
    expect(dash.openRequests).toBe(1);
    expect(dash.steps.some((s: { key: string }) => s.key === 'requests')).toBe(true);
    const page = (await http().get('/workspace/company/application').set('Cookie', cookie).expect(200)).body;
    expect(page.current.requests[0]).toMatchObject({ id: req.id, body: 'لطفاً گواهی ثبت شرکت را بارگذاری کنید.', status: 'open' });
    const other = await appliedCompany();
    await http().post(`/workspace/company/application/requests/${req.id}/reply`).set('Cookie', other.cookie).send({ body: 'نه' }).expect(404);
    const after = (await http().post(`/workspace/company/application/requests/${req.id}/reply`).set('Cookie', cookie).send({ body: 'در بخش مدارک بارگذاری شد.' }).expect(201)).body;
    expect(after.current.requests[0]).toMatchObject({ status: 'answered', reply: { body: 'در بخش مدارک بارگذاری شد.' } });
    await http().post(`/workspace/company/application/requests/${req.id}/reply`).set('Cookie', cookie).send({ body: 'دوباره' }).expect(404);
    const closed = (await http().post(`/coach/admission/applications/${applicationId}/requests/${req.id}/close`).set('Cookie', coach).expect(201)).body;
    expect(closed.requests[0].status).toBe('closed');
    expect((await http().get('/workspace/company/dashboard').set('Cookie', cookie).expect(200)).body.openRequests).toBe(0);
  });
});

describe('finance core: prices, charges, gateway and discount codes (P-56)', () => {
  const SUPER = '09000000021';
  const FINANCE = '09000000022';
  const USER_MANAGER = '09000000023';

  it('prices courses, keeps settings history, guards sensitive settings and validates discount codes', async () => {
    const admin = await signIn(SUPER);
    const finance = await signIn(FINANCE);
    const users = await signIn(USER_MANAGER);
    const company = await signIn('09000000003');
    const published = await prisma.client.course.create({ data: { title: '[آزمایشی] دوره‌ی قیمت‌دار', summary: 'خلاصه', status: 'published' } });
    const draft = await prisma.client.course.create({ data: { title: '[آزمایشی] دوره‌ی پیش‌نویس', summary: 'خلاصه', status: 'draft' } });

    // Access: the finance nav capability for reading; company and other admins are refused.
    await http().get('/admin/finance').set('Cookie', users).expect(403);
    await http().get('/admin/finance/pricing').set('Cookie', company).expect(403);
    const overview = (await http().get('/admin/finance').set('Cookie', finance).expect(200)).body;
    expect(overview).toMatchObject({ canManage: true, canConfigure: true, gateway: { enabled: false, provider: 'test', testAllowed: true } });

    // Pricing: Toman in, IRR stored; only a published course can be on sale; stale saves are refused.
    let pricing = (await http().get('/admin/finance/pricing').set('Cookie', finance).expect(200)).body;
    const row = (p: { courses: { courseId: string }[] }, id: string) => p.courses.find((c) => c.courseId === id) as unknown as { priceIrr: number | null; status: string; version: number; history: unknown[] };
    expect(row(pricing, published.id)).toMatchObject({ priceIrr: null, status: 'draft', version: 0 });
    await http().put(`/admin/finance/pricing/${draft.id}`).set('Cookie', finance).send({ priceToman: '۲۰۰٬۰۰۰', status: 'on_sale', version: 0 }).expect(400);
    await http().put(`/admin/finance/pricing/${published.id}`).set('Cookie', finance).send({ priceToman: '', status: 'on_sale', version: 0 }).expect(400);
    pricing = (await http().put(`/admin/finance/pricing/${published.id}`).set('Cookie', finance).send({ priceToman: '۲۰۰٬۰۰۰', status: 'on_sale', version: 0 }).expect(200)).body;
    expect(row(pricing, published.id)).toMatchObject({ priceIrr: 2_000_000, status: 'on_sale', version: 1 });
    await http().put(`/admin/finance/pricing/${published.id}`).set('Cookie', finance).send({ priceToman: '250000', status: 'on_sale', version: 0 }).expect(409);
    pricing = (await http().put(`/admin/finance/pricing/${published.id}`).set('Cookie', finance).send({ priceToman: '250000', status: 'paused', version: 1 }).expect(200)).body;
    expect(row(pricing, published.id).history).toHaveLength(2);
    expect(pricing.programs.length).toBeGreaterThan(0);

    // Charges and gateway: only finance.configure; each save is a new version, the old one stays as history.
    const charges = { charges: [{ label: 'مالیات بر ارزش افزوده', percent: '۱۰', base: 'after_discount', enabled: true }], version: 0 };
    await http().put('/admin/finance/settings/charges').set('Cookie', finance).send({ ...charges, charges: [{ ...charges.charges[0], percent: '120' }] }).expect(400);
    let settings = (await http().put('/admin/finance/settings/charges').set('Cookie', finance).send(charges).expect(200)).body;
    expect(settings.charges).toMatchObject({ version: 1, items: [{ label: 'مالیات بر ارزش افزوده', percentBp: 1000, base: 'after_discount', enabled: true }] });
    await http().put('/admin/finance/settings/charges').set('Cookie', finance).send(charges).expect(409);
    settings = (await http().put('/admin/finance/settings/gateway').set('Cookie', finance).send({ enabled: true, provider: 'test', merchantId: '', version: 0 }).expect(200)).body;
    expect(settings.gateway).toMatchObject({ enabled: true, provider: 'test', version: 1, credentialsReady: true });
    expect(settings.history.map((h: { kind: string }) => h.kind)).toEqual(['gateway', 'charges']);
    await http().put('/admin/finance/settings/gateway').set('Cookie', finance).send({ enabled: true, provider: 'zarinpal', version: 1 }).expect(400);
    // Without the sensitive permission, settings can be read but not changed.
    const profile = await prisma.client.permissionProfile.create({ data: { key: `fin_view_${Date.now()}`, name: 'فقط مالی', description: '', permissions: ['finance.manage'] } });
    const viewer = await prisma.client.user.create({ data: { mobile: `0939${String(Date.now()).slice(-7)}`, fullName: 'مدیر مالی بدون تنظیمات', roles: { create: { role: 'admin' } } } });
    await prisma.client.adminPermissionGrant.create({ data: { userId: viewer.id, profileId: profile.id } });
    const limited = await signIn(viewer.mobile);
    expect((await http().get('/admin/finance/settings').set('Cookie', limited).expect(200)).body.canConfigure).toBe(false);
    await http().put('/admin/finance/settings/gateway').set('Cookie', limited).send({ enabled: false, provider: 'test', version: 1 }).expect(403);

    // Discount codes: normalised code, kind-specific value, dates, unique, priced courses only, versioned.
    const code = { code: ' grad-15 ', description: 'فارغ‌التحصیلان', kind: 'percent', percent: '۱۵', amountToman: '', maxDiscountToman: '۵۰۰٬۰۰۰', validFrom: '2026-01-01', validTo: '2030-12-30', maxUses: '100', oncePerCompany: true, audience: 'graduated', companyId: '', offeringIds: [published.id], active: true };
    await http().post('/admin/finance/discounts').set('Cookie', finance).send({ ...code, percent: '' }).expect(400);
    await http().post('/admin/finance/discounts').set('Cookie', finance).send({ ...code, validTo: '2025-01-01' }).expect(400);
    await http().post('/admin/finance/discounts').set('Cookie', finance).send({ ...code, offeringIds: [draft.id] }).expect(400);
    const created = (await http().post('/admin/finance/discounts').set('Cookie', finance).send(code).expect(201)).body;
    expect(created).toMatchObject({ code: 'GRAD-15', kind: 'percent', percentBp: 1500, amountIrr: null, maxDiscountIrr: 5_000_000, audience: 'graduated', state: 'active', used: 0, offerings: [{ courseId: published.id }] });
    await http().post('/admin/finance/discounts').set('Cookie', finance).send(code).expect(409);
    await http().put(`/admin/finance/discounts/${created.id}`).set('Cookie', finance).send({ ...code, active: false, version: 0 }).expect(409);
    const off = (await http().put(`/admin/finance/discounts/${created.id}`).set('Cookie', finance).send({ ...code, kind: 'fixed', amountToman: '50000', active: false, version: created.version }).expect(200)).body;
    expect(off).toMatchObject({ kind: 'fixed', amountIrr: 500_000, percentBp: null, maxDiscountIrr: null, state: 'inactive' });
    const list = (await http().get('/admin/finance/discounts').set('Cookie', finance).expect(200)).body;
    expect(list.courses.map((c: { courseId: string }) => c.courseId)).toContain(published.id);
    expect(list.companies.length).toBeGreaterThan(0);
    await http().post('/admin/finance/discounts').set('Cookie', users).send({ ...code, code: 'OTHER-1' }).expect(403);

    const audit = await prisma.client.auditLog.findMany({ where: { action: { in: ['offering.created', 'offering.updated', 'finance.charges_updated', 'finance.gateway_updated', 'discount_code.created', 'discount_code.deactivated'] } } });
    expect(new Set(audit.map((a) => a.action)).size).toBe(6);
    void admin;
  });
});

describe('company orders, invoices and online payments (P-57)', () => {
  const FINANCE = '09000000022';
  const uniq = () => `09${String(Date.now()).slice(-6)}${Math.floor(Math.random() * 900 + 100)}`;
  async function registered(name: string) {
    const mobile = uniq();
    await clearOtp(mobile);
    await http().post('/auth/otp/request').send({ mobile, purpose: 'register' }).expect(200);
    const res = await http().post('/auth/register').send({ fullName: 'خریدار آزمایشی', companyName: name, mobile, code: '11111' }).expect(200);
    return ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('radar_session='))!.split(';')[0]!;
  }

  it('orders a course with a server-checked discount, pays through the verified test gateway, gets an invoice and the course', async () => {
    const fin = await signIn(FINANCE);
    const course = await prisma.client.course.create({ data: { title: '[آزمایشی] دوره‌ی فروشی', summary: 'خلاصه', status: 'published', lessons: { create: { position: 1, title: 'درس اول', body: 'متن', minutes: 5 } } }, include: { lessons: true } });
    const second = await prisma.client.course.create({ data: { title: '[آزمایشی] دوره‌ی دوم', summary: 'خلاصه', status: 'published' } });
    const price = async (id: string, toman: string) => {
      const v = (await http().get('/admin/finance/pricing').set('Cookie', fin).expect(200)).body.courses.find((c: { courseId: string }) => c.courseId === id).version;
      await http().put(`/admin/finance/pricing/${id}`).set('Cookie', fin).send({ priceToman: toman, status: 'on_sale', version: v }).expect(200);
    };
    await price(course.id, '1000000');
    await price(second.id, '500000');
    let s = (await http().get('/admin/finance/settings').set('Cookie', fin).expect(200)).body;
    s = (await http().put('/admin/finance/settings/charges').set('Cookie', fin).send({ charges: [{ label: 'مالیات بر ارزش افزوده', percent: '10', base: 'after_discount', enabled: true }], version: s.charges.version }).expect(200)).body;
    // Gateway off: the order and proforma still work, payment is blocked.
    await http().put('/admin/finance/settings/gateway').set('Cookie', fin).send({ enabled: false, provider: 'test', version: s.gateway.version }).expect(200);
    const code = `BUY${Date.now().toString(36).toUpperCase()}`;
    const base = { description: '', amountToman: '', maxDiscountToman: '', validFrom: '', validTo: '', maxUses: '', companyId: '', active: true };
    await http().post('/admin/finance/discounts').set('Cookie', fin).send({ ...base, code, kind: 'percent', percent: '20', oncePerCompany: true, audience: 'registered', offeringIds: [course.id] }).expect(201);
    await http().post('/admin/finance/discounts').set('Cookie', fin).send({ ...base, code: `${code}-G`, kind: 'percent', percent: '20', oncePerCompany: true, audience: 'graduated', offeringIds: [] }).expect(201);

    const buyer = await registered('[آزمایشی] شرکت خریدار');
    const shop = (await http().get('/workspace/company/finance').set('Cookie', buyer).expect(200)).body;
    expect(shop.courses.find((c: { courseId: string }) => c.courseId === course.id)).toMatchObject({ state: 'available', priceIrr: 10_000_000 });
    expect(shop.gatewayReady).toBe(false);

    // Quotes: a code for another group is refused with a reason; the right one applies server-side.
    const wrong = (await http().post('/workspace/company/finance/quote').set('Cookie', buyer).send({ courseId: course.id, code: `${code}-G` }).expect(200)).body;
    expect(wrong.discount).toMatchObject({ applied: false, message: 'این کد تخفیف برای گروه دیگری از شرکت‌هاست.' });
    expect(wrong.breakdown.totalIrr).toBe(11_000_000);
    const q = (await http().post('/workspace/company/finance/quote').set('Cookie', buyer).send({ courseId: course.id, code: code.toLowerCase() }).expect(200)).body;
    expect(q.breakdown).toEqual({ baseIrr: 10_000_000, discountIrr: 2_000_000, charges: [{ label: 'مالیات بر ارزش افزوده', percentBp: 1000, base: 'after_discount', amountIrr: 800_000 }], totalIrr: 8_800_000 });
    await http().post('/workspace/company/finance/orders').set('Cookie', buyer).send({ courseId: course.id, code: 'NOPE-1' }).expect(400);

    // The order freezes the price; ordering again returns the same open order.
    const order = (await http().post('/workspace/company/finance/orders').set('Cookie', buyer).send({ courseId: course.id, code }).expect(201)).body;
    expect(order).toMatchObject({ status: 'awaiting_payment', discountCode: code, invoiceNumber: null, canPay: false, canCancel: true, buyer: { companyName: '[آزمایشی] شرکت خریدار' } });
    expect(order.number).toMatch(/^RD-\d{6}$/);
    expect(order.proformaNumber).toMatch(/^PF-\d{6}$/);
    expect(order.breakdown.totalIrr).toBe(8_800_000);
    expect((await http().post('/workspace/company/finance/orders').set('Cookie', buyer).send({ courseId: course.id, code: '' }).expect(201)).body.id).toBe(order.id);
    await price(course.id, '2000000');
    expect((await http().get(`/workspace/company/finance/orders/${order.id}`).set('Cookie', buyer).expect(200)).body.breakdown.totalIrr).toBe(8_800_000);
    await http().post(`/workspace/company/finance/orders/${order.id}/pay`).set('Cookie', buyer).send({ idempotencyKey: 'k-blocked-0001' }).expect(400);

    // Another company never sees it.
    const other = await registered('[آزمایشی] شرکت دیگر');
    await http().get(`/workspace/company/finance/orders/${order.id}`).set('Cookie', other).expect(404);

    // Pay: one attempt per idempotency key; the browser coming back proves nothing until the bank is asked.
    s = (await http().get('/admin/finance/settings').set('Cookie', fin).expect(200)).body;
    await http().put('/admin/finance/settings/gateway').set('Cookie', fin).send({ enabled: true, provider: 'test', version: s.gateway.version }).expect(200);
    const key = `k-${Date.now()}`;
    const pay = (await http().post(`/workspace/company/finance/orders/${order.id}/pay`).set('Cookie', buyer).send({ idempotencyKey: key }).expect(200)).body;
    expect(pay.redirectUrl).toMatch(/^\/pay\/test\/T[0-9a-f]{24}$/);
    expect((await http().post(`/workspace/company/finance/orders/${order.id}/pay`).set('Cookie', buyer).send({ idempotencyKey: key }).expect(200)).body).toEqual(pay);
    const authority = pay.redirectUrl.split('/').pop();
    const bank = (await http().get(`/payments/test-gateway/${authority}`).expect(200)).body;
    expect(bank).toMatchObject({ amountIrr: 8_800_000, status: 'pending' });
    const early = await http().get('/payments/callback/test').query({ authority }).expect(302);
    expect(early.headers.location).toContain(`/workspace/company/finance/orders/${order.id}?payment=${pay.paymentId}`);
    let v = (await http().get(`/workspace/company/finance/orders/${order.id}`).set('Cookie', buyer).expect(200)).body;
    expect(v.status).toBe('awaiting_payment');
    expect(v.payments[0]).toMatchObject({ status: 'unknown', canVerify: true });
    expect(v.canCancel).toBe(false);
    await http().post(`/payments/test-gateway/${authority}`).send({ outcome: 'paid' }).expect(200);
    await http().get('/payments/callback/test').query({ authority }).expect(302);
    await http().get('/payments/callback/test').query({ authority }).expect(302);
    v = (await http().get(`/workspace/company/finance/orders/${order.id}`).set('Cookie', buyer).expect(200)).body;
    expect(v).toMatchObject({ status: 'paid', canPay: false, canCancel: false });
    expect(v.invoiceNumber).toMatch(/^INV-\d{6}$/);
    expect(v.payments[0]).toMatchObject({ status: 'succeeded', referenceId: expect.stringMatching(/^\d{9}$/), canVerify: false });
    expect(await prisma.client.invoice.count({ where: { orderId: order.id } })).toBe(1);
    expect(await prisma.client.entitlement.count({ where: { orderId: order.id } })).toBe(1);

    // The course opens for the (registered) buyer in the learning center; buying again is refused.
    const learning = (await http().get('/workspace/company/learning').set('Cookie', buyer).expect(200)).body;
    expect(learning.purchased.map((c: { id: string }) => c.id)).toEqual([course.id]);
    await http().get(`/workspace/company/learning/courses/${course.id}`).set('Cookie', buyer).expect(200);
    const done = (await http().post(`/workspace/company/learning/courses/${course.id}/lessons/${course.lessons[0]!.id}/complete`).set('Cookie', buyer).expect(200)).body;
    expect(done.done).toMatchObject({ by: 'خریدار آزمایشی' });
    await http().get(`/workspace/company/learning/courses/${second.id}`).set('Cookie', buyer).expect(403);
    await http().post('/workspace/company/finance/orders').set('Cookie', buyer).send({ courseId: course.id }).expect(409);
    expect((await http().get('/workspace/company/finance').set('Cookie', buyer).expect(200)).body.courses.find((c: { courseId: string }) => c.courseId === course.id).state).toBe('owned');

    // Cancel an unpaid order; a cancelled bank attempt leaves the order payable.
    const o2 = (await http().post('/workspace/company/finance/orders').set('Cookie', buyer).send({ courseId: second.id }).expect(201)).body;
    const p2 = (await http().post(`/workspace/company/finance/orders/${o2.id}/pay`).set('Cookie', buyer).send({ idempotencyKey: `k2-${Date.now()}` }).expect(200)).body;
    const a2 = p2.redirectUrl.split('/').pop();
    await http().post(`/payments/test-gateway/${a2}`).send({ outcome: 'cancelled' }).expect(200);
    await http().get('/payments/callback/test').query({ authority: a2 }).expect(302);
    let v2 = (await http().get(`/workspace/company/finance/orders/${o2.id}`).set('Cookie', buyer).expect(200)).body;
    expect(v2).toMatchObject({ status: 'awaiting_payment', canPay: true, canCancel: true, payments: [{ status: 'cancelled' }] });
    await http().post(`/workspace/company/finance/orders/${o2.id}/cancel`).set('Cookie', buyer).send({ version: v2.version + 1 }).expect(409);
    v2 = (await http().post(`/workspace/company/finance/orders/${o2.id}/cancel`).set('Cookie', buyer).send({ version: v2.version }).expect(200)).body;
    expect(v2.status).toBe('cancelled');

    // A participant does not pay for a course its program includes.
    const participant = await signIn('09000000003');
    const enrollment = await prisma.client.enrollment.findFirstOrThrow({ where: { company: { members: { some: { user: { mobile: '09000000003' } } } }, level: 'accepted', subStatus: 'active' } });
    await prisma.client.courseProgram.create({ data: { courseId: second.id, programId: enrollment.programId } });
    expect((await http().get('/workspace/company/finance').set('Cookie', participant).expect(200)).body.courses.find((c: { courseId: string }) => c.courseId === second.id).state).toBe('included');
    await http().post('/workspace/company/finance/quote').set('Cookie', participant).send({ courseId: second.id }).expect(409);

    // Admin: the code was used once; the audit trail has the whole story.
    const codes = (await http().get('/admin/finance/discounts').set('Cookie', fin).expect(200)).body.codes;
    expect(codes.find((c: { code: string }) => c.code === code).used).toBe(1);
    const actions = (await prisma.client.auditLog.findMany({ where: { entityId: order.id } })).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(['order.created', 'payment.started', 'payment.verified', 'order.paid']));
  });
});

describe('finance orders, transactions and refunds (P-58)', () => {
  const FINANCE = '09000000022';
  const uniq = () => `09${String(Date.now()).slice(-6)}${Math.floor(Math.random() * 900 + 100)}`;
  async function registered(name: string) {
    const mobile = uniq();
    await clearOtp(mobile);
    await http().post('/auth/otp/request').send({ mobile, purpose: 'register' }).expect(200);
    const res = await http().post('/auth/register').send({ fullName: 'خریدار استرداد', companyName: name, mobile, code: '11111' }).expect(200);
    return ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('radar_session='))!.split(';')[0]!;
  }
  async function payOnce(buyer: string, orderId: string) {
    const p = (await http().post(`/workspace/company/finance/orders/${orderId}/pay`).set('Cookie', buyer).send({ idempotencyKey: `k-${Date.now()}-${Math.random()}` }).expect(200)).body;
    const authority = p.redirectUrl.split('/').pop();
    await http().post(`/payments/test-gateway/${authority}`).send({ outcome: 'paid' }).expect(200);
    return { authority, paymentId: p.paymentId as string };
  }

  it('lists orders and payments, refunds partly then fully through the gateway, and takes the course back', async () => {
    const fin = await signIn(FINANCE);
    const course = await prisma.client.course.create({ data: { title: '[آزمایشی] دوره‌ی استرداد', summary: 'خلاصه', status: 'published' } });
    const v0 = (await http().get('/admin/finance/pricing').set('Cookie', fin).expect(200)).body.courses.find((c: { courseId: string }) => c.courseId === course.id).version;
    await http().put(`/admin/finance/pricing/${course.id}`).set('Cookie', fin).send({ priceToman: '300000', status: 'on_sale', version: v0 }).expect(200);
    let s = (await http().get('/admin/finance/settings').set('Cookie', fin).expect(200)).body;
    s = (await http().put('/admin/finance/settings/charges').set('Cookie', fin).send({ charges: [], version: s.charges.version }).expect(200)).body;
    if (!s.gateway.enabled) await http().put('/admin/finance/settings/gateway').set('Cookie', fin).send({ enabled: true, provider: 'test', version: s.gateway.version }).expect(200);

    const name = `[آزمایشی] شرکت استرداد ${Date.now()}`;
    const buyer = await registered(name);
    const order = (await http().post('/workspace/company/finance/orders').set('Cookie', buyer).send({ courseId: course.id }).expect(201)).body;
    // Two attempts both paid at the bank: the second is a duplicate kept for refund.
    const first = (await http().post(`/workspace/company/finance/orders/${order.id}/pay`).set('Cookie', buyer).send({ idempotencyKey: `a-${Date.now()}` }).expect(200)).body;
    const second = await payOnce(buyer, order.id);
    const a1 = first.redirectUrl.split('/').pop();
    await http().post(`/payments/test-gateway/${a1}`).send({ outcome: 'paid' }).expect(200);
    await http().get('/payments/callback/test').query({ authority: second.authority }).expect(302);
    await http().get('/payments/callback/test').query({ authority: a1 }).expect(302);

    // Lists: search by company name and by number; payments filtered to duplicates.
    const list = (await http().get('/admin/finance/orders').query({ q: name }).set('Cookie', fin).expect(200)).body;
    expect(list.items).toHaveLength(1);
    expect(list.items[0]).toMatchObject({ id: order.id, status: 'paid', totalIrr: 3_000_000, companyName: name, refundedIrr: 0 });
    expect((await http().get('/admin/finance/orders').query({ q: order.number }).set('Cookie', fin).expect(200)).body.items[0].id).toBe(order.id);
    const byCompany = (await http().get('/admin/finance/orders').query({ company: list.items[0].companyId }).set('Cookie', fin).expect(200)).body;
    expect(byCompany).toMatchObject({ total: 1, company: { name }, totals: { paidIrr: 3_000_000 } });
    const dups = (await http().get('/admin/finance/payments').query({ status: 'duplicate', q: name }).set('Cookie', fin).expect(200)).body;
    expect(dups.items).toHaveLength(1);
    expect(dups.items[0]).toMatchObject({ id: first.paymentId, duplicate: true, status: 'succeeded' });

    let v = (await http().get(`/admin/finance/orders/${order.id}`).set('Cookie', fin).expect(200)).body;
    expect(v).toMatchObject({ canRefund: true, refundedIrr: 0, accessRevoked: false });
    const main = v.payments.find((p: { duplicate: boolean }) => !p.duplicate);
    expect(main).toMatchObject({ id: second.paymentId, refundableIrr: 3_000_000 });

    // Who may refund: finance.refund only (a coach has no finance at all).
    const coach = await signIn('09000000011');
    await http().get(`/admin/finance/orders/${order.id}`).set('Cookie', coach).expect(403);
    const body = (x: object) => ({ full: false, amountToman: '', reason: 'درخواست شرکت پس از شروع دوره', idempotencyKey: `r-${Date.now()}-${Math.random()}`, version: v.version, ...x });
    await http().post(`/admin/finance/orders/${order.id}/payments/${first.paymentId}/refund`).set('Cookie', fin).send(body({ amountToman: '' })).expect(400);
    await http().post(`/admin/finance/orders/${order.id}/payments/${first.paymentId}/refund`).set('Cookie', fin).send(body({ full: true, reason: 'کم' })).expect(400);
    await http().post(`/admin/finance/orders/${order.id}/payments/${main.id}/refund`).set('Cookie', fin).send(body({ amountToman: '400000' })).expect(400);
    await http().post(`/admin/finance/orders/${order.id}/payments/${main.id}/refund`).set('Cookie', fin).send(body({ amountToman: '100000', version: v.version + 1 })).expect(409);

    // The duplicate payment comes back in full; the order itself stays paid.
    const dupKey = `dup-${Date.now()}`;
    v = (await http().post(`/admin/finance/orders/${order.id}/payments/${first.paymentId}/refund`).set('Cookie', fin).send(body({ full: true, reason: 'پرداخت تکراری', idempotencyKey: dupKey })).expect(200)).body;
    expect(v).toMatchObject({ status: 'paid', refundedIrr: 3_000_000, accessRevoked: false });
    expect(v.refunds[0]).toMatchObject({ amountIrr: 3_000_000, status: 'succeeded', reason: 'پرداخت تکراری', number: expect.stringMatching(/^RF-\d{6}$/) });
    // Repeating the same request (same key) does nothing more.
    const again = (await http().post(`/admin/finance/orders/${order.id}/payments/${first.paymentId}/refund`).set('Cookie', fin).send(body({ full: true, reason: 'پرداخت تکراری', idempotencyKey: dupKey, version: 1 })).expect(200)).body;
    expect(again.refunds).toHaveLength(1);

    // Partial refund of the real payment: access stays; the company sees the refund without the reason.
    v = (await http().post(`/admin/finance/orders/${order.id}/payments/${main.id}/refund`).set('Cookie', fin).send(body({ amountToman: '100٬000', version: v.version })).expect(200)).body;
    expect(v).toMatchObject({ status: 'partially_refunded', refundedIrr: 4_000_000, accessRevoked: false });
    expect(v.payments.find((p: { id: string }) => p.id === main.id)).toMatchObject({ refundedIrr: 1_000_000, refundableIrr: 2_000_000 });
    let mine = (await http().get(`/workspace/company/finance/orders/${order.id}`).set('Cookie', buyer).expect(200)).body;
    expect(mine.status).toBe('partially_refunded');
    expect(mine.refunds).toHaveLength(2);
    expect(JSON.stringify(mine)).not.toContain('درخواست شرکت');
    expect((await http().get('/workspace/company/learning').set('Cookie', buyer).expect(200)).body.purchased.map((c: { id: string }) => c.id)).toContain(course.id);

    // The rest: fully refunded, the course is taken back and can be bought again.
    v = (await http().post(`/admin/finance/orders/${order.id}/payments/${main.id}/refund`).set('Cookie', fin).send(body({ full: true, version: v.version })).expect(200)).body;
    expect(v).toMatchObject({ status: 'refunded', refundedIrr: 6_000_000, accessRevoked: true, canRefund: false });
    mine = (await http().get(`/workspace/company/finance/orders/${order.id}`).set('Cookie', buyer).expect(200)).body;
    expect(mine.status).toBe('refunded');
    expect((await http().get('/workspace/company/learning').set('Cookie', buyer).expect(200)).body.purchased).toEqual([]);
    expect((await http().get('/workspace/company/finance').set('Cookie', buyer).expect(200)).body.courses.find((c: { courseId: string }) => c.courseId === course.id).state).toBe('available');
    expect((await http().get('/admin/finance/orders').query({ status: 'refunds', q: name }).set('Cookie', fin).expect(200)).body.items).toHaveLength(1);
    expect((await http().get('/admin/finance/payments').query({ status: 'refunded', q: name }).set('Cookie', fin).expect(200)).body.items).toHaveLength(2);

    const actions = (await prisma.client.auditLog.findMany({ where: { entityId: order.id, action: { startsWith: 'refund.' } } })).map((a) => a.action);
    expect(actions).toEqual(['refund.succeeded', 'refund.succeeded', 'refund.succeeded']);
  });
});

describe('finance reports and CSV exports (P-59)', () => {
  const FINANCE = '09000000022';
  const uniq = () => `09${String(Date.now()).slice(-6)}${Math.floor(Math.random() * 900 + 100)}`;
  async function registered(name: string) {
    const mobile = uniq();
    await clearOtp(mobile);
    await http().post('/auth/otp/request').send({ mobile, purpose: 'register' }).expect(200);
    const res = await http().post('/auth/register').send({ fullName: 'خریدار گزارش', companyName: name, mobile, code: '11111' }).expect(200);
    return ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('radar_session='))!.split(';')[0]!;
  }
  async function buy(buyer: string, courseId: string, code = '') {
    const order = (await http().post('/workspace/company/finance/orders').set('Cookie', buyer).send({ courseId, code }).expect(201)).body;
    const p = (await http().post(`/workspace/company/finance/orders/${order.id}/pay`).set('Cookie', buyer).send({ idempotencyKey: `k-${Date.now()}-${Math.random()}` }).expect(200)).body;
    const authority = p.redirectUrl.split('/').pop();
    await http().post(`/payments/test-gateway/${authority}`).send({ outcome: 'paid' }).expect(200);
    await http().get('/payments/callback/test').query({ authority }).expect(302);
    return { order, paymentId: p.paymentId as string };
  }

  it('sums revenue, discounts, tax and refunds for a range and exports orders, payments and refunds as CSV', async () => {
    const fin = await signIn(FINANCE);
    const a = await prisma.client.course.create({ data: { title: '[آزمایشی] دوره‌ی گزارش الف', summary: 'خلاصه', status: 'published' } });
    const b = await prisma.client.course.create({ data: { title: '[آزمایشی] دوره‌ی گزارش ب', summary: 'خلاصه', status: 'published' } });
    for (const [id, toman] of [[a.id, '1000000'], [b.id, '500000']] as const) {
      const v = (await http().get('/admin/finance/pricing').set('Cookie', fin).expect(200)).body.courses.find((c: { courseId: string }) => c.courseId === id).version;
      await http().put(`/admin/finance/pricing/${id}`).set('Cookie', fin).send({ priceToman: toman, status: 'on_sale', version: v }).expect(200);
    }
    let s = (await http().get('/admin/finance/settings').set('Cookie', fin).expect(200)).body;
    s = (await http().put('/admin/finance/settings/charges').set('Cookie', fin).send({ charges: [{ label: 'مالیات بر ارزش افزوده', percent: '10', base: 'after_discount', enabled: true }], version: s.charges.version }).expect(200)).body;
    if (!s.gateway.enabled) await http().put('/admin/finance/settings/gateway').set('Cookie', fin).send({ enabled: true, provider: 'test', version: s.gateway.version }).expect(200);
    const code = `REP${Date.now().toString(36).toUpperCase()}`;
    await http().post('/admin/finance/discounts').set('Cookie', fin).send({ code, description: '', kind: 'percent', percent: '20', amountToman: '', maxDiscountToman: '', validFrom: '', validTo: '', maxUses: '', oncePerCompany: true, audience: 'all', companyId: '', offeringIds: [], active: true }).expect(201);

    const name = `[آزمایشی] شرکت گزارش ${Date.now()}`;
    const buyer = await registered(name);
    const one = await buy(buyer, a.id, code); // 1,000,000 − 20% + 10% tax = 880,000 toman
    const two = await buy(buyer, b.id); // 500,000 + 10% = 550,000 toman
    // A partial refund of the second order.
    const v = (await http().get(`/admin/finance/orders/${two.order.id}`).set('Cookie', fin).expect(200)).body;
    await http().post(`/admin/finance/orders/${two.order.id}/payments/${two.paymentId}/refund`).set('Cookie', fin).send({ full: false, amountToman: '50000', reason: 'جبران یک جلسه‌ی برگزارنشده', idempotencyKey: `r-${Date.now()}`, version: v.version }).expect(200);
    const companyId = v.companyId as string;

    // The report (default range = last 30 Tehran days), narrowed to this company.
    const r = (await http().get('/admin/finance/reports').query({ company: companyId }).set('Cookie', fin).expect(200)).body;
    expect(r.range).toMatchObject({ days: 30, bucket: 'day', preset: '30d' });
    expect(r.filters.company).toEqual({ id: companyId, name });
    expect(r.totals).toEqual({ grossIrr: 14_300_000, baseIrr: 15_000_000, discountIrr: 2_000_000, chargesIrr: 1_300_000, refundsIrr: 500_000, netIrr: 13_800_000, paidOrders: 2, averageIrr: 7_150_000 });
    expect(r.orders.byStatus).toMatchObject({ paid: 1, partially_refunded: 1 });
    expect(r.payments).toMatchObject({ succeeded: 2, succeededIrr: 14_300_000, duplicate: 0 });
    expect(r.refunds).toMatchObject({ succeeded: 1, amountIrr: 500_000, duplicateIrr: 0, failed: 0 });
    expect(r.series).toHaveLength(30);
    expect(r.series.at(-1)).toMatchObject({ grossIrr: 14_300_000, refundsIrr: 500_000 });
    expect(r.byCourse.map((c: { title: string; netIrr: number }) => [c.title, c.netIrr])).toEqual([[a.title, 8_800_000], [b.title, 5_000_000]]);
    expect(r.charges).toEqual([{ label: 'مالیات بر ارزش افزوده', orders: 2, amountIrr: 1_300_000 }]);
    expect(r.discounts).toEqual([expect.objectContaining({ code, uses: 1, discountIrr: 2_000_000 })]);
    expect(r.companies).toEqual([{ companyId, name, orders: 2, netIrr: 13_800_000 }]);
    expect(r.canExport).toBe(true);
    // Course filter and a monthly range.
    const byCourse = (await http().get('/admin/finance/reports').query({ company: companyId, course: b.id }).set('Cookie', fin).expect(200)).body;
    expect(byCourse.totals).toMatchObject({ grossIrr: 5_500_000, refundsIrr: 500_000, paidOrders: 1 });
    expect(byCourse.filters.course).toEqual({ id: b.id, title: b.title });
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(new Date());
    const year = new Date(Date.parse(`${today}T00:00:00Z`) - 200 * 86_400_000).toISOString().slice(0, 10);
    const long = (await http().get('/admin/finance/reports').query({ company: companyId, from: year, to: today }).set('Cookie', fin).expect(200)).body;
    expect(long.range.bucket).toBe('month');
    expect(long.series.reduce((x: number, p: { grossIrr: number }) => x + p.grossIrr, 0)).toBe(14_300_000);
    await http().get('/admin/finance/reports').query({ from: today, to: year }).set('Cookie', fin).expect(400);
    await http().get('/admin/finance/reports').query({ from: '2020-01-01', to: today }).set('Cookie', fin).expect(400);

    // CSV: UTF-8 with BOM, Persian header, exact rials, one row per record.
    const orders = await http().get('/admin/finance/reports/export').query({ kind: 'orders', company: companyId }).set('Cookie', fin).buffer(true).parse((res, cb) => { let d = ''; res.setEncoding('utf8'); res.on('data', (c: string) => (d += c)); res.on('end', () => cb(null, d)); }).expect(200);
    expect(orders.headers['content-type']).toContain('text/csv');
    expect(orders.headers['content-disposition']).toMatch(/^attachment; filename="radar-orders-\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.csv"$/);
    const lines = (orders.body as string).split('\r\n').filter(Boolean);
    expect(lines[0]!.startsWith('\uFEFFشماره سفارش,')).toBe(true);
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain(one.order.number);
    expect(lines[1]).toContain(',10000000,2000000,800000,8800000,0,پرداخت‌شده');
    expect(lines[2]).toContain(',5000000,0,500000,5500000,500000,بخشی مسترد شد');
    const refunds = await http().get('/admin/finance/reports/export').query({ kind: 'refunds', company: companyId }).set('Cookie', fin).buffer(true).parse((res, cb) => { let d = ''; res.setEncoding('utf8'); res.on('data', (c: string) => (d += c)); res.on('end', () => cb(null, d)); }).expect(200);
    expect((refunds.body as string).split('\r\n').filter(Boolean)).toHaveLength(2);
    expect(refunds.body).toContain('جبران یک جلسه‌ی برگزارنشده');
    await http().get('/admin/finance/reports/export').query({ kind: 'payments', company: companyId }).set('Cookie', fin).expect(200);
    await http().get('/admin/finance/reports/export').query({ kind: 'invoices' }).set('Cookie', fin).expect(400);

    // Who may: no finance at all → 403; finance view without finance.export sees the report but cannot export.
    const coach = await signIn('09000000011');
    await http().get('/admin/finance/reports').set('Cookie', coach).expect(403);
    const profile = await prisma.client.permissionProfile.findUniqueOrThrow({ where: { key: 'financial_admin' } });
    await prisma.client.permissionProfile.update({ where: { id: profile.id }, data: { permissions: profile.permissions.filter((p) => p !== 'finance.export') } });
    try {
      const viewer = await signIn(FINANCE);
      expect((await http().get('/admin/finance/reports').set('Cookie', viewer).expect(200)).body.canExport).toBe(false);
      await http().get('/admin/finance/reports/export').query({ kind: 'orders' }).set('Cookie', viewer).expect(403);
    } finally {
      await prisma.client.permissionProfile.update({ where: { id: profile.id }, data: { permissions: profile.permissions } });
    }
    const exported = await prisma.client.auditLog.findMany({ where: { action: 'finance.exported', actorId: (await prisma.client.user.findUniqueOrThrow({ where: { mobile: FINANCE } })).id }, orderBy: { at: 'desc' }, take: 3 });
    expect(exported.map((e) => (e.data as { kind: string }).kind).sort()).toEqual(['orders', 'payments', 'refunds']);
  });
});

describe('support tickets (P-60)', () => {
  const AGENT = '09000000024';
  const uniq = () => `09${String(Date.now()).slice(-6)}${Math.floor(Math.random() * 900 + 100)}`;
  async function registered(name: string) {
    const mobile = uniq();
    await clearOtp(mobile);
    await http().post('/auth/otp/request').send({ mobile, purpose: 'register' }).expect(200);
    const res = await http().post('/auth/register').send({ fullName: 'عضو اول', companyName: name, mobile, code: '11111' }).expect(200);
    return { mobile, cookie: ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('radar_session='))!.split(';')[0]! };
  }
  const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

  it('company members share tickets; support answers, assigns and closes; history and internal notes stay internal', async () => {
    const a = await registered(`[آزمایشی] شرکت تیکت ${Date.now()}`);
    const companyId = (await prisma.client.companyMember.findFirstOrThrow({ where: { user: { mobile: a.mobile } } })).companyId;
    // A second member of the same company (added directly).
    const second = await prisma.client.user.create({ data: { mobile: uniq(), fullName: 'عضو دوم', roles: { create: { role: 'company_member' } } } });
    await prisma.client.companyMember.create({ data: { companyId, userId: second.id } });
    const b = await signIn(second.mobile);
    const other = await registered('[آزمایشی] شرکت دیگر تیکت');

    const list0 = (await http().get('/workspace/company/support').set('Cookie', a.cookie).expect(200)).body;
    expect(list0.categories.map((c: { name: string }) => c.name)).toEqual(['مشکل فنی', 'مالی و پرداخت', 'دسترسی به حساب', 'استفاده از سامانه', 'سایر موارد']);
    const finance = list0.categories[1].id;

    // Attachment first, then the ticket.
    const file = (await http().post('/workspace/company/support/files').query({ name: 'رسید.pdf' }).set('Cookie', a.cookie).set('Content-Type', 'application/octet-stream').send(PDF).expect(201)).body;
    await http().post('/workspace/company/support').set('Cookie', a.cookie).send({ categoryId: finance, subject: 'کم', body: 'کوتاه' }).expect(400);
    const t = (await http().post('/workspace/company/support').set('Cookie', a.cookie).send({ categoryId: finance, subject: 'فاکتور سفارش صادر نشد', body: 'پرداخت موفق بود ولی فاکتور نمی‌بینیم.', fileIds: [file.id] }).expect(201)).body;
    expect(t).toMatchObject({ status: 'open', priority: 'normal', category: { name: 'مالی و پرداخت' }, createdByName: 'عضو اول', canReply: true, canClose: true, canRate: false });
    expect(t.number).toMatch(/^TK-\d{6}$/);
    expect(t.thread[0].files[0]).toMatchObject({ id: file.id, name: 'رسید.pdf' });

    // The other member sees and answers it; another company never does.
    expect((await http().get('/workspace/company/support').set('Cookie', b).expect(200)).body.tickets.map((x: { id: string }) => x.id)).toContain(t.id);
    await http().get(`/workspace/company/support/${t.id}`).set('Cookie', other.cookie).expect(404);
    await http().get(`/workspace/company/support/${t.id}/files/${file.id}`).set('Cookie', other.cookie).expect(404);
    await http().get(`/workspace/company/support/${t.id}/files/${file.id}`).set('Cookie', b).expect(200);
    // A coach has no support area; a finance admin may not work tickets.
    await http().get('/admin/support/tickets').set('Cookie', await signIn('09000000011')).expect(403);
    await http().get('/admin/support/tickets').set('Cookie', await signIn('09000000022')).expect(403);

    // Support: the queue, an internal note, then a public reply (which also takes the ticket).
    const agent = await signIn(AGENT);
    const q = (await http().get('/admin/support/tickets').query({ filter: 'unassigned', q: 'فاکتور سفارش' }).set('Cookie', agent).expect(200)).body;
    expect(q.items.map((x: { id: string }) => x.id)).toContain(t.id);
    expect(q.agents.map((x: { name: string }) => x.name)).toContain('کارشناس پشتیبانی آزمایشی');
    expect((await http().get('/admin/support/tickets').query({ q: t.number }).set('Cookie', agent).expect(200)).body.items[0].id).toBe(t.id);
    let v = (await http().get(`/admin/support/tickets/${t.id}`).set('Cookie', agent).expect(200)).body;
    expect(v).toMatchObject({ canManage: true, assignee: null, company: { id: companyId } });
    v = (await http().post(`/admin/support/tickets/${t.id}/messages`).set('Cookie', agent).send({ body: 'سفارش را در مالی بررسی کنید.', internal: true }).expect(200)).body;
    expect(v).toMatchObject({ status: 'open', firstResponseAt: null, assignee: null });
    v = (await http().put(`/admin/support/tickets/${t.id}`).set('Cookie', agent).send({ priority: 'urgent', version: v.version }).expect(200)).body;
    await http().put(`/admin/support/tickets/${t.id}`).set('Cookie', agent).send({ priority: 'important', version: v.version - 1 }).expect(409);
    await http().put(`/admin/support/tickets/${t.id}`).set('Cookie', agent).send({ assigneeId: second.id, version: v.version }).expect(400);
    v = (await http().post(`/admin/support/tickets/${t.id}/messages`).set('Cookie', agent).send({ body: 'فاکتور صادر شد؛ از صفحه‌ی سفارش ببینید.', status: 'waiting_user' }).expect(200)).body;
    expect(v).toMatchObject({ status: 'waiting_user', priority: 'urgent', assignee: { name: 'کارشناس پشتیبانی آزمایشی' } });
    expect(v.firstResponseAt).not.toBeNull();
    expect(v.thread.map((m: { internal: boolean }) => m.internal)).toEqual([false, true, false]);
    expect(v.history.map((h: { kind: string }) => h.kind)).toEqual(['created', 'priority', 'assigned', 'status']);

    // The company never sees the note; writing back puts the ticket in the queue again.
    let c = (await http().get(`/workspace/company/support/${t.id}`).set('Cookie', b).expect(200)).body;
    expect(c.thread).toHaveLength(2);
    expect(JSON.stringify(c)).not.toContain('در مالی بررسی');
    expect(c).toMatchObject({ status: 'waiting_user', assigneeName: 'کارشناس پشتیبانی آزمایشی' });
    expect(c.history).toBeUndefined();
    c = (await http().post(`/workspace/company/support/${t.id}/messages`).set('Cookie', b).send({ body: 'دیدیم، ممنون.' }).expect(200)).body;
    expect(c.status).toBe('open');
    expect((await http().get('/admin/support/tickets').query({ filter: 'awaiting' }).set('Cookie', agent).expect(200)).body.items.map((x: { id: string }) => x.id)).toContain(t.id);

    // Close, rate once, reopen (clears the rating), close again.
    c = (await http().post(`/workspace/company/support/${t.id}/close`).set('Cookie', a.cookie).send({ version: c.version }).expect(200)).body;
    expect(c).toMatchObject({ status: 'closed', canReply: false, canRate: true, canReopen: true });
    await http().post(`/workspace/company/support/${t.id}/messages`).set('Cookie', a.cookie).send({ body: 'سلام دوباره' }).expect(409);
    c = (await http().post(`/workspace/company/support/${t.id}/rating`).set('Cookie', a.cookie).send({ rating: 5, comment: 'سریع بود' }).expect(200)).body;
    expect(c.rating).toMatchObject({ value: 5, comment: 'سریع بود' });
    await http().post(`/workspace/company/support/${t.id}/rating`).set('Cookie', b).send({ rating: 1 }).expect(409);
    c = (await http().post(`/workspace/company/support/${t.id}/reopen`).set('Cookie', b).send({ version: c.version }).expect(200)).body;
    expect(c).toMatchObject({ status: 'open', rating: null });
    v = (await http().post(`/admin/support/tickets/${t.id}/close`).set('Cookie', agent).send({ version: c.version }).expect(200)).body;
    expect(v.status).toBe('closed');
    expect(v.history.map((h: { kind: string }) => h.kind)).toEqual(['created', 'priority', 'assigned', 'status', 'status', 'closed', 'rated', 'reopened', 'closed']);
    const actions = (await prisma.client.auditLog.findMany({ where: { entityId: t.id }, orderBy: { at: 'asc' } })).map((x) => x.action);
    expect(actions).toEqual(expect.arrayContaining(['ticket.created', 'ticket.note', 'ticket.priority', 'ticket.replied', 'ticket.closed', 'ticket.rated', 'ticket.reopened']));
  });

  it('desk settings: working hours, categories, canned responses and the performance report (P-61)', async () => {
    const agent = await signIn(AGENT);
    const coach = await signIn('09000000011');
    const finance = await signIn('09000000022');
    const a = await registered(`[آزمایشی] شرکت ساعات کاری ${Date.now()}`);
    for (const path of ['/admin/support/hours', '/admin/support/categories', '/admin/support/responses', '/admin/support/report']) {
      await http().get(path).set('Cookie', coach).expect(403);
      await http().get(path).set('Cookie', finance).expect(403);
    }

    // Working hours: none yet → no status for companies; tickets are always accepted.
    await prisma.client.supportSettings.deleteMany();
    let h = (await http().get('/admin/support/hours').set('Cookie', agent).expect(200)).body;
    expect(h).toMatchObject({ hours: null, version: 0, availability: null, canManage: true });
    expect((await http().get('/workspace/company/support').set('Cookie', a.cookie).expect(200)).body.availability).toBeNull();
    const day = (open: boolean, from = '00:00', to = '23:59') => ({ open, from, to });
    const week = (open: boolean) => Object.fromEntries(['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'].map((k) => [k, day(open)]));
    await http().put('/admin/support/hours').set('Cookie', agent).send({ days: { ...week(true), sat: day(true, '16:00', '08:00') }, version: 0 }).expect(400);
    h = (await http().put('/admin/support/hours').set('Cookie', agent).send({ days: week(false), holidays: [{ date: '2027-03-21', label: 'نوروز' }], notice: 'پاسخ‌ها در ساعات کاری داده می‌شود.', version: 0 }).expect(200)).body;
    expect(h).toMatchObject({ version: 1, availability: { open: false, nextOpenAt: null }, updatedByName: 'کارشناس پشتیبانی آزمایشی' });
    let list = (await http().get('/workspace/company/support').set('Cookie', a.cookie).expect(200)).body;
    expect(list.availability).toMatchObject({ open: false, notice: 'پاسخ‌ها در ساعات کاری داده می‌شود.' });
    const tech = list.categories[0].id;
    const t1 = (await http().post('/workspace/company/support').set('Cookie', a.cookie).send({ categoryId: tech, subject: 'خارج از ساعت کاری', body: 'این تیکت شب ثبت می‌شود.' }).expect(201)).body;
    expect((await prisma.client.supportTicket.findUniqueOrThrow({ where: { id: t1.id } })).outsideHours).toBe(true);
    await http().put('/admin/support/hours').set('Cookie', agent).send({ days: week(true), version: 0 }).expect(409);
    h = (await http().put('/admin/support/hours').set('Cookie', agent).send({ days: week(true), version: 1 }).expect(200)).body;
    expect(h.availability.open).toBe(true);
    const t2 = (await http().post('/workspace/company/support').set('Cookie', a.cookie).send({ categoryId: tech, subject: 'در ساعت کاری', body: 'این تیکت روز ثبت می‌شود.' }).expect(201)).body;
    expect((await prisma.client.supportTicket.findUniqueOrThrow({ where: { id: t2.id } })).outsideHours).toBe(false);

    // Categories: add, rename, retire (hidden from companies, kept for old tickets), reorder; names are unique.
    const name = `آموزش و دوره‌ها ${Date.now()}`;
    let cats = (await http().post('/admin/support/categories').set('Cookie', agent).send({ name, description: 'خرید و دسترسی به دوره‌ها.' }).expect(201)).body;
    const added = cats.items.find((c: { name: string }) => c.name === name);
    expect(added).toMatchObject({ active: true, builtIn: false, tickets: 0 });
    await http().post('/admin/support/categories').set('Cookie', agent).send({ name: 'مشکل فنی' }).expect(400);
    expect((await http().get('/workspace/company/support').set('Cookie', a.cookie).expect(200)).body.categories.map((c: { name: string }) => c.name)).toContain(name);
    cats = (await http().post(`/admin/support/categories/${added.id}/move`).set('Cookie', agent).send({ direction: 'up' }).expect(200)).body;
    const pos = cats.items.findIndex((c: { id: string }) => c.id === added.id);
    expect(cats.items[pos + 1].id).not.toBe(added.id);
    cats = (await http().put(`/admin/support/categories/${tech}`).set('Cookie', agent).send({ name: 'مشکل فنی', description: 'خطا و کار نکردن صفحه.', active: false }).expect(200)).body;
    expect(cats.items.find((c: { id: string }) => c.id === tech)).toMatchObject({ active: false, builtIn: true });
    expect(cats.items.find((c: { id: string }) => c.id === tech).tickets).toBeGreaterThanOrEqual(2);
    expect((await http().get('/workspace/company/support').set('Cookie', a.cookie).expect(200)).body.categories.map((c: { id: string }) => c.id)).not.toContain(tech);
    await http().put(`/admin/support/categories/${tech}`).set('Cookie', agent).send({ name: 'مشکل فنی', description: 'خطا، کار نکردن صفحه یا دکمه، مشکل بارگذاری فایل.', active: true }).expect(200);

    // Canned responses: the ticket's category first in the reply box; edits are versioned.
    const general = (await http().post('/admin/support/responses').set('Cookie', agent).send({ title: `خوش‌آمد ${Date.now()}`, body: 'سلام، درخواست شما رسید.' }).expect(201)).body;
    const techTitle = `پاک کردن حافظه‌ی مرورگر ${Date.now()}`;
    let canned = (await http().post('/admin/support/responses').set('Cookie', agent).send({ title: techTitle, body: 'لطفاً یک بار صفحه را با Ctrl+F5 دوباره باز کنید.', categoryId: tech }).expect(201)).body;
    expect(canned.items.length).toBeGreaterThanOrEqual(general.items.length + 1);
    await http().post('/admin/support/responses').set('Cookie', agent).send({ title: techTitle, body: 'تکراری' }).expect(400);
    const v = (await http().get(`/admin/support/tickets/${t1.id}`).set('Cookie', agent).expect(200)).body;
    expect(v.canned[0].title).toBe(techTitle);
    const row = canned.items.find((c: { title: string }) => c.title === techTitle);
    canned = (await http().put(`/admin/support/responses/${row.id}`).set('Cookie', agent).send({ title: techTitle, body: row.body, categoryId: tech, active: false, version: row.version }).expect(200)).body;
    await http().put(`/admin/support/responses/${row.id}`).set('Cookie', agent).send({ title: techTitle, body: row.body, active: true, version: row.version }).expect(409);
    expect((await http().get(`/admin/support/tickets/${t1.id}`).set('Cookie', agent).expect(200)).body.canned.map((c: { title: string }) => c.title)).not.toContain(techTitle);

    // Performance: first response and resolution times, per agent and per category, ratings.
    await http().post(`/admin/support/tickets/${t1.id}/messages`).set('Cookie', agent).send({ body: 'بررسی شد.' }).expect(200);
    const c1 = (await http().get(`/workspace/company/support/${t1.id}`).set('Cookie', a.cookie).expect(200)).body;
    await http().post(`/workspace/company/support/${t1.id}/close`).set('Cookie', a.cookie).send({ version: c1.version }).expect(200);
    await http().post(`/workspace/company/support/${t1.id}/rating`).set('Cookie', a.cookie).send({ rating: 4 }).expect(200);
    const r = (await http().get('/admin/support/report').set('Cookie', agent).expect(200)).body;
    expect(r.range).toMatchObject({ preset: '30d', bucket: 'day', days: 30 });
    expect(r.totals.created).toBeGreaterThanOrEqual(2);
    expect(r.totals.createdOutsideHours).toBeGreaterThanOrEqual(1);
    expect(r.firstResponse.count).toBeGreaterThanOrEqual(1);
    expect(r.resolution.count).toBeGreaterThanOrEqual(1);
    expect(r.rating.distribution[3]).toBeGreaterThanOrEqual(1);
    expect(r.series.reduce((s: number, x: { created: number }) => s + x.created, 0)).toBe(r.totals.created);
    const me = r.byAgent.find((x: { name: string }) => x.name === 'کارشناس پشتیبانی آزمایشی');
    expect(me.replies).toBeGreaterThanOrEqual(1);
    expect(me.firstResponse.count).toBeGreaterThanOrEqual(1);
    expect(r.byCategory.find((c: { id: string }) => c.id === tech).created).toBeGreaterThanOrEqual(2);
    await http().get('/admin/support/report').query({ from: '2026-02-01', to: '2025-01-01' }).set('Cookie', agent).expect(400);
    const actions = (await prisma.client.auditLog.findMany({ where: { action: { startsWith: 'support.' } } })).map((x) => x.action);
    expect(actions).toEqual(expect.arrayContaining(['support.hours', 'support.category.created', 'support.category.updated', 'support.canned.created', 'support.canned.updated']));
    await prisma.client.supportSettings.deleteMany();
  });
});

describe('activity history (P-62)', () => {
  it('system admins search the append-only log; others cannot read it', async () => {
    const admin = await signIn('09000000021');
    const finance = await signIn('09000000022');
    const coach = await signIn('09000000011');
    await http().get('/admin/reports/activity').set('Cookie', finance).expect(403);
    await http().get('/admin/reports/activity').set('Cookie', coach).expect(403);
    const all = (await http().get('/admin/reports/activity').set('Cookie', admin).expect(200)).body;
    expect(all.total).toBeGreaterThan(0);
    expect(all.items.length).toBeLessThanOrEqual(all.pageSize);
    expect(all.groups.length).toBeGreaterThan(0);
    const first = all.items[0];
    expect(first).toHaveProperty('groupLabel');
    // Filters: group, actor, record, date range.
    const auth = (await http().get('/admin/reports/activity').query({ group: 'auth' }).set('Cookie', admin).expect(200)).body;
    expect(auth.items.every((x: { action: string }) => x.action.startsWith('auth.'))).toBe(true);
    if (first.actor) {
      const mine = (await http().get('/admin/reports/activity').query({ actor: first.actor.id }).set('Cookie', admin).expect(200)).body;
      expect(mine.actor.id).toBe(first.actor.id);
      expect(mine.items.every((x: { actor: { id: string } | null }) => x.actor?.id === first.actor.id)).toBe(true);
    }
    if (first.entityId) {
      const rec = (await http().get('/admin/reports/activity').query({ entity: first.entityId }).set('Cookie', admin).expect(200)).body;
      expect(rec.items.map((x: { id: string }) => x.id)).toContain(first.id);
    }
    expect((await http().get('/admin/reports/activity').query({ from: '2020-01-01', to: '2020-01-02' }).set('Cookie', admin).expect(200)).body.total).toBe(0);
    await http().get('/admin/reports/activity').query({ from: '2026-02-01', to: '2025-01-01' }).set('Cookie', admin).expect(400);
    // The database refuses to change or remove a record.
    await expect(prisma.client.auditLog.update({ where: { id: first.id }, data: { ip: 'x' } })).rejects.toThrow();
    await expect(prisma.client.auditLog.delete({ where: { id: first.id } })).rejects.toThrow();
  });
});

describe('report builder (P-63)', () => {
  const r = (def: object) => JSON.stringify(def);

  it('runs definitions over module sources with each source’s permission', async () => {
    const admin = await signIn('09000000021');
    const finance = await signIn('09000000022');
    const agent = await signIn('09000000024');
    await http().get('/admin/reports/builder').set('Cookie', agent).expect(403);

    const home = (await http().get('/admin/reports/builder').set('Cookie', admin).expect(200)).body;
    const keys = home.sources.map((s: { key: string }) => s.key);
    expect(keys).toEqual(['enrollments', 'applications', 'tasks', 'periodic_reports', 'course_progress', 'events', 'mentorship', 'orders', 'tickets']);
    expect(home.sources.every((s: { locked: string | null; canExport: boolean }) => s.locked === null && s.canExport)).toBe(true);

    // The finance admin reads only finance and cannot export (no reports.export).
    const fin = (await http().get('/admin/reports/builder').set('Cookie', finance).expect(200)).body;
    const open = fin.sources.filter((s: { locked: string | null }) => !s.locked).map((s: { key: string }) => s.key);
    expect(open).toEqual(['orders']);
    expect(fin.sources.find((s: { key: string }) => s.key === 'orders').canExport).toBe(false);
    await http().get('/admin/reports/builder/run').query({ r: r({ source: 'enrollments', columns: ['company'] }) }).set('Cookie', finance).expect(403);
    await http().get('/admin/reports/builder/export').query({ r: r({ source: 'orders', columns: ['number'] }) }).set('Cookie', finance).expect(403);

    // Filters (any/all), sort and search.
    const all = (await http().get('/admin/reports/builder/run').query({ r: r({ source: 'enrollments', columns: ['company', 'program', 'position', 'members'] }) }).set('Cookie', admin).expect(200)).body;
    expect(all.total).toBeGreaterThan(0);
    expect(all.columns.map((c: { key: string }) => c.key)).toEqual(['company', 'program', 'position', 'members']);
    expect(all.totals.members).toBeGreaterThan(0);
    const participants = (await http().get('/admin/reports/builder/run').query({ r: r({ source: 'enrollments', columns: ['company', 'position'], filters: [{ field: 'position', op: 'in', values: ['participant'] }], sort: { field: 'company', dir: 'desc' } }) }).set('Cookie', admin).expect(200)).body;
    expect(participants.rows.every((row: string[]) => row[1] === 'participant')).toBe(true);
    const names = participants.rows.map((row: string[]) => row[0]);
    expect(names).toEqual([...names].sort((a: string, b: string) => b.localeCompare(a, 'fa')));
    const either = (await http().get('/admin/reports/builder/run').query({ r: r({ source: 'enrollments', columns: ['position'], match: 'any', filters: [{ field: 'position', op: 'in', values: ['participant'] }, { field: 'position', op: 'in', values: ['applicant'] }] }) }).set('Cookie', admin).expect(200)).body;
    expect(either.total).toBeGreaterThanOrEqual(participants.total);
    const first = all.rows[0][0] as string;
    const searched = (await http().get('/admin/reports/builder/run').query({ r: r({ source: 'enrollments', columns: ['company'], q: first }) }).set('Cookie', admin).expect(200)).body;
    expect(searched.rows.every((row: string[]) => row[0].includes(first))).toBe(true);

    // Every source runs with its default columns.
    for (const s of home.sources) {
      const res = (await http().get('/admin/reports/builder/run').query({ r: r({ source: s.key, columns: s.defaultColumns, sort: s.defaultSort }) }).set('Cookie', admin).expect(200)).body;
      expect(res.columns).toHaveLength(s.defaultColumns.length);
    }

    // Bad definitions are refused with a Persian reason.
    const bad = await http().get('/admin/reports/builder/run').query({ r: r({ source: 'enrollments', columns: ['nope'] }) }).set('Cookie', admin).expect(400);
    expect(bad.body.message).toContain('ستون');
    await http().get('/admin/reports/builder/run').query({ r: r({ source: 'enrollments', columns: ['company'], filters: [{ field: 'members', op: 'gte', value: 'x' }] }) }).set('Cookie', admin).expect(400);
    await http().get('/admin/reports/builder/run').query({ r: '{oops' }).set('Cookie', admin).expect(400);
    await http().get('/admin/reports/builder/run').query({ r: r({ source: 'nope', columns: ['a'] }) }).set('Cookie', admin).expect(404);
  });

  it('exports CSV with an audit entry and keeps saved reports per owner', async () => {
    const admin = await signIn('09000000021');
    const finance = await signIn('09000000022');
    const def = { source: 'orders', columns: ['number', 'company', 'total', 'createdAt'], sort: { field: 'createdAt', dir: 'desc' } };
    const csv = await http().get('/admin/reports/builder/export').query({ r: r(def) }).set('Cookie', admin).expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text.split('\r\n')[0]).toBe('\uFEFFشماره سفارش,شرکت,مبلغ کل (ریال),تاریخ ثبت');
    const log = await prisma.client.auditLog.findFirst({ where: { action: 'report_builder.exported' }, orderBy: { at: 'desc' } });
    expect(log?.entityId).toBe('orders');

    const saved = (await http().post('/admin/reports/saved').set('Cookie', admin).send({ name: 'سفارش‌های اخیر', shared: true, definition: def }).expect(201)).body;
    let home = (await http().get('/admin/reports/builder').set('Cookie', finance).expect(200)).body;
    const row = home.saved.find((s: { id: string }) => s.id === saved.id);
    expect(row).toMatchObject({ mine: false, shared: true, available: true, version: 1 });
    // Only the owner (or a system admin) changes it; stale versions conflict.
    await http().put(`/admin/reports/saved/${saved.id}`).set('Cookie', finance).send({ name: 'تغییر', shared: true, definition: def, version: 1 }).expect(403);
    await http().put(`/admin/reports/saved/${saved.id}`).set('Cookie', admin).send({ name: 'سفارش‌های پرداخت‌شده', shared: false, definition: { ...def, filters: [{ field: 'status', op: 'in', values: ['paid'] }] }, version: 1 }).expect(200);
    await http().put(`/admin/reports/saved/${saved.id}`).set('Cookie', admin).send({ name: 'تغییر', shared: false, definition: def, version: 1 }).expect(409);
    home = (await http().get('/admin/reports/builder').set('Cookie', finance).expect(200)).body;
    expect(home.saved.find((s: { id: string }) => s.id === saved.id)).toBeUndefined();
    await http().delete(`/admin/reports/saved/${saved.id}`).set('Cookie', admin).expect(204);
    const gone = await prisma.client.auditLog.findFirst({ where: { action: 'report_builder.deleted', entityId: saved.id } });
    expect((gone?.data as { definition: { filters: unknown[] } }).definition.filters).toHaveLength(1);
  });
});

describe('data import and export (P-64)', () => {
  const upload = (cookie: string, target: string, name: string, body: Buffer | string) =>
    http().post('/admin/reports/imports').query({ target, name }).set('Cookie', cookie).set('Content-Type', 'application/octet-stream').send(Buffer.isBuffer(body) ? body : Buffer.from(body, 'utf8'));

  it('maps, previews, imports valid users and reports problems', async () => {
    const admin = await signIn('09000000021');
    const finance = await signIn('09000000022');
    const suffix = String(Date.now()).slice(-6);
    const m1 = `0935${suffix}1`;
    const m2 = `0935${suffix}2`;
    const csv = `\uFEFFنام,تلفن همراه,ایمیل,نقش\r\nکوچ وارداتی یک,${m1},one@example.com,کوچ\r\nمنتور وارداتی,${m2},,منتور، شورا\r\nتکرار,${m1},,کوچ\r\nبی‌نقش,0935${suffix}3,,مدیر\r\nقدیمی,09000000011,,کوچ\r\n`;
    await upload(finance, 'users', 'staff.csv', csv).expect(403);
    await upload(admin, 'users', 'staff.pdf', 'x').expect(400);
    const job = (await upload(admin, 'users', 'staff.csv', csv).expect(201)).body;
    expect(job.status).toBe('mapping');
    expect(job.headers).toEqual(['نام', 'تلفن همراه', 'ایمیل', 'نقش']);
    expect(job.mapping).toEqual({ fullName: 0, mobile: 1, email: 2, roles: 3 });

    await http().put(`/admin/reports/imports/${job.id}/mapping`).set('Cookie', admin).send({ mapping: { fullName: 0, mobile: null, email: 2, roles: 3 }, version: job.version }).expect(400);
    const preview = (await http().put(`/admin/reports/imports/${job.id}/mapping`).set('Cookie', admin).send({ mapping: job.mapping, version: job.version }).expect(200)).body;
    expect(preview.counts).toMatchObject({ total: 5, ok: 1, warning: 1, duplicate: 2, error: 1 });
    expect(preview.rows[0].status).toBe('error');
    expect(preview.canCommit).toBe(true);
    await http().post(`/admin/reports/imports/${job.id}/commit`).set('Cookie', admin).send({ version: job.version }).expect(409);
    const done = (await http().post(`/admin/reports/imports/${job.id}/commit`).set('Cookie', admin).send({ version: preview.version }).expect(200)).body;
    expect(done.status).toBe('done');
    expect(done.counts).toMatchObject({ created: 2, failed: 0 });
    const u2 = await prisma.client.user.findUnique({ where: { mobile: m2 }, include: { roles: true } });
    expect(u2?.roles.map((r) => r.role).sort()).toEqual(['council', 'mentor']);
    await http().post(`/admin/reports/imports/${done.id}/commit`).set('Cookie', admin).send({ version: done.version }).expect(409);

    const problems = await http().get(`/admin/reports/imports/${job.id}/problems`).set('Cookie', admin).expect(200);
    expect(problems.text.split('\r\n').filter(Boolean)).toHaveLength(4);
    expect(await prisma.client.auditLog.count({ where: { action: 'import.completed', entityId: job.id } })).toBe(1);
    const center = (await http().get('/admin/reports/data').set('Cookie', admin).expect(200)).body;
    expect(center.jobs[0].id).toBe(job.id);
    expect(center.targets.map((t: { key: string }) => t.key).sort()).toEqual(['partners', 'users']);
  });

  it('reads Excel, refuses old .xls, and exports the report builder as xlsx', async () => {
    const admin = await signIn('09000000021');
    const tpl = await http().get('/admin/reports/imports/template').query({ target: 'partners' }).set('Cookie', admin).expect(200);
    expect(tpl.text.split('\r\n')[0]).toContain('نام سازمان');
    const xlsx = await http().get('/admin/reports/builder/export').query({ r: JSON.stringify({ source: 'enrollments', columns: ['company', 'members'] }), format: 'xlsx' }).set('Cookie', admin).buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    }).expect(200);
    expect(xlsx.headers['content-type']).toContain('spreadsheetml');
    // The exported workbook reads back as an import file.
    const up = await upload(admin, 'partners', 'companies.xlsx', xlsx.body as Buffer).expect(201);
    const job = up.body;
    expect(job.headers).toEqual(['شرکت', 'تعداد اعضای تیم']);
    expect(job.mapping.name).toBe(0);
    await http().post(`/admin/reports/imports/${job.id}/cancel`).set('Cookie', admin).send({ version: job.version }).expect(200);
    await upload(admin, 'partners', 'old.xls', 'not excel').expect(400);
  });
});

describe('internal CRM (P-65)', () => {
  it('admins and coaches share records, contacts, follow-ups and an append-only history', async () => {
    const admin = await signIn('09000000021');
    const coach = await signIn('09000000011');
    const finance = await signIn('09000000022');
    const mentor = await signIn('09000000012');
    const company = await signIn('09000000003');
    const name = `سازمان آزمایشی CRM ${Date.now()}`;
    await http().get('/admin/crm').set('Cookie', finance).expect(403);
    await http().get('/coach/crm').set('Cookie', mentor).expect(403);
    await http().get('/coach/crm').set('Cookie', company).expect(403);

    const list = (await http().get('/coach/crm').set('Cookie', coach).expect(200)).body;
    expect(list.canEdit).toBe(true);
    const coachUser = await prisma.client.user.findUniqueOrThrow({ where: { mobile: '09000000011' } });
    expect(list.owners.map((o: { id: string }) => o.id)).toContain(coachUser.id);
    await http().post('/admin/crm').set('Cookie', admin).send({ name, category: 'nope' }).expect(400);
    await http().post('/admin/crm').set('Cookie', admin).send({ name, category: 'institution', ownerId: '00000000-0000-4000-8000-000000000999' }).expect(400);
    const { id } = (await http().post('/admin/crm').set('Cookie', admin).send({ name, category: 'institution', ownerId: coachUser.id, email: 'info@example.org', nextFollowUp: '2020-01-01' }).expect(201)).body;
    await http().post('/coach/crm').set('Cookie', coach).send({ name, category: 'supporter' }).expect(409);

    const mine = (await http().get('/coach/crm').query({ owner: 'me', due: 'overdue' }).set('Cookie', coach).expect(200)).body;
    expect(mine.rows.find((r: { id: string }) => r.id === id)?.overdue).toBe(true);

    let rec = (await http().post(`/coach/crm/${id}/contacts`).set('Cookie', coach).send({ name: 'مخاطب نمونه', title: 'مدیر روابط عمومی', phone: '031-1234567' }).expect(200)).body;
    expect(rec.contactList).toHaveLength(1);
    await http().post(`/coach/crm/${id}/entries`).set('Cookie', coach).send({ kind: 'meeting', subject: 'جلسه‌ی آشنایی', occurredOn: '2999-01-01' }).expect(400);
    rec = (await http().post(`/coach/crm/${id}/entries`).set('Cookie', coach).send({ kind: 'meeting', subject: 'جلسه‌ی آشنایی', body: 'شرح جلسه', occurredOn: '2026-12-01', nextFollowUp: '2099-03-01' }).expect(200)).body;
    expect(rec.nextFollowUp).toBe('2099-03-01');
    expect(rec.overdue).toBe(false);
    expect(rec.entries.map((e: { kind: string }) => e.kind)).toEqual(expect.arrayContaining(['meeting', 'change']));

    await http().put(`/admin/crm/${id}`).set('Cookie', admin).send({ ...pickRecord(rec), status: 'active', version: rec.version - 1 }).expect(409);
    rec = (await http().put(`/admin/crm/${id}`).set('Cookie', admin).send({ ...pickRecord(rec), status: 'active', version: rec.version }).expect(200)).body;
    expect(rec.status).toBe('active');
    expect(rec.entries[0].subject).toContain('رابطه‌ی فعال');

    const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
    rec = (await http().post(`/admin/crm/${id}/documents`).query({ name: 'تفاهم‌نامه.pdf', subject: 'پیش‌نویس تفاهم‌نامه' }).set('Cookie', admin).set('Content-Type', 'application/octet-stream').send(pdf).expect(200)).body;
    const doc = rec.entries.find((e: { kind: string }) => e.kind === 'document');
    expect(doc.file.name).toBe('تفاهم‌نامه.pdf');
    await http().get(`/coach/crm/${id}/files/${doc.file.id}`).set('Cookie', coach).expect(200);

    const entry = await prisma.client.crmEntry.findFirstOrThrow({ where: { recordId: id } });
    await expect(prisma.client.crmEntry.update({ where: { id: entry.id }, data: { subject: 'x' } })).rejects.toThrow();
    expect(await prisma.client.auditLog.count({ where: { entityId: id, action: { startsWith: 'crm.' } } })).toBeGreaterThanOrEqual(5);
  });
});

function pickRecord(r: Record<string, unknown>) {
  const owner = r.owner as { id: string } | null;
  return { name: r.name, category: r.category, status: r.status, ownerId: owner?.id ?? '', summary: r.summary, city: r.city, phone: r.phone, email: r.email, website: r.website, address: r.address, nextFollowUp: r.nextFollowUp };
}

describe('backup and recovery (P-67)', () => {
  it('backs up database and files, refuses unsafe restores, restores with a safety backup and keeps the activity history', async () => {
    const admin = await signIn('09000000021');
    await http().get('/admin/backup').set('Cookie', await signIn('09000000022')).expect(403);
    await http().get('/admin/backup').set('Cookie', await signIn('09000000023')).expect(403);

    // Something with a stored file, so the backup carries files too.
    const before = (await http().post('/admin/crm').set('Cookie', admin).send({ name: `رابطه‌ی پیش از پشتیبان ${Date.now()}`, category: 'supporter' }).expect(201)).body.id;
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
    const doc = (await http().post(`/admin/crm/${before}/documents`).query({ name: 'سند.pdf', subject: 'سند نمونه' }).set('Cookie', admin).set('Content-Type', 'application/octet-stream').send(pdf).expect(200)).body.entries.find((e: { kind: string }) => e.kind === 'document').file;

    let center = (await http().get('/admin/backup').set('Cookie', admin).expect(200)).body;
    expect(center.settings).toEqual({ enabled: true, hour: 3, keep: 14 });
    center = (await http().post('/admin/backup/runs').set('Cookie', admin).send({ note: 'آزمون' }).expect(200)).body;
    const run = center.runs[0];
    expect(run, JSON.stringify(run)).toMatchObject({ kind: 'manual', status: 'succeeded', restorable: true, actor: expect.any(String) });
    expect(run.fileCount).toBeGreaterThanOrEqual(1);
    expect(run.tables).toBeGreaterThan(20);
    expect(existsSync(path.join(process.env.BACKUP_DIR!, run.id, 'db.dump'))).toBe(true);
    expect(existsSync(path.join(process.env.BACKUP_DIR!, run.id, 'manifest.json'))).toBe(true);

    // Changes after the backup: a new record, and a stored file lost from storage.
    const after = (await http().post('/admin/crm').set('Cookie', admin).send({ name: `رابطه‌ی پس از پشتیبان ${Date.now()}`, category: 'contact' }).expect(201)).body.id;
    const stored = await prisma.client.storedFile.findUniqueOrThrow({ where: { id: doc.id } });
    const filePath = path.join('.data/files', ...stored.storageKey.split('/'));
    rmSync(filePath);

    await http().post(`/admin/backup/runs/${run.id}/restore`).set('Cookie', admin).send({ confirm: 'بله', note: 'آزمون بازیابی' }).expect(400);
    await http().post(`/admin/backup/runs/${run.id}/restore`).set('Cookie', await signIn('09000000022')).send({ confirm: 'بازیابی', note: 'آزمون بازیابی' }).expect(403);
    const res = (await http().post(`/admin/backup/runs/${run.id}/restore`).set('Cookie', admin).send({ confirm: 'بازیابی', note: 'آزمون بازیابی' }).expect(200)).body;
    expect(res, JSON.stringify(res)).toMatchObject({ status: 'succeeded', backup: { id: run.id } });
    expect(res.filesRestored).toBeGreaterThanOrEqual(1);
    expect(existsSync(filePath)).toBe(true);

    // The database is back to the backup: the later record is gone, the earlier one is there.
    expect(await prisma.client.crmRecord.findUnique({ where: { id: after } })).toBeNull();
    expect(await prisma.client.crmRecord.findUnique({ where: { id: before } })).not.toBeNull();
    // The activity history and the backup records survive the restore.
    expect(await prisma.client.auditLog.count({ where: { action: 'crm.created', entityId: after } })).toBe(1);
    expect(await prisma.client.auditLog.count({ where: { action: 'backup.restored', entityId: run.id } })).toBe(1);
    const admin2 = await signIn('09000000021');
    center = (await http().get('/admin/backup').set('Cookie', admin2).expect(200)).body;
    expect(center.restores[0]).toMatchObject({ status: 'succeeded', note: 'آزمون بازیابی' });
    const safety = center.runs.find((r: { id: string }) => r.id === center.restores[0].safetyBackupId);
    expect(safety).toMatchObject({ kind: 'pre_restore', status: 'succeeded' });

    // A backup taken with an older database structure is not restored from the panel.
    await prisma.client.backupRun.update({ where: { id: safety.id }, data: { schemaVersion: '20200101000000_old' } });
    await http().post(`/admin/backup/runs/${safety.id}/restore`).set('Cookie', admin2).send({ confirm: 'بازیابی', note: 'آزمون بازیابی' }).expect(409);

    // Retention keeps the newest successful backups.
    await http().put('/admin/backup/settings').set('Cookie', admin2).send({ enabled: false, hour: 2, keep: 1 }).expect(400);
    center = (await http().put('/admin/backup/settings').set('Cookie', admin2).send({ enabled: false, hour: 2, keep: 3 }).expect(200)).body;
    expect(center.nextRunAt).toBeNull();
    expect(center.runs.filter((r: { status: string }) => r.status === 'succeeded').length).toBeLessThanOrEqual(3);
  });
});

describe('system settings and integrations (P-68)', () => {
  it('shows integration status to system admins only, with secrets by name and presence, never their values', async () => {
    const admin = await signIn('09000000021');
    await http().get('/admin/reports/system').set('Cookie', await signIn('09000000022')).expect(403);
    await http().get('/admin/reports/system').set('Cookie', await signIn('09000000011')).expect(403);
    process.env.FILES_S3_SECRET_ACCESS_KEY = 'never-shown-secret-value';
    try {
      const res = await http().get('/admin/reports/system').set('Cookie', admin).expect(200);
      expect(res.text).not.toContain('never-shown-secret-value');
      expect(res.text).not.toContain(process.env.DATABASE_URL!);
      const v = res.body;
      expect(v.general).toMatchObject({ env: 'test', timezone: 'Asia/Tehran', schemaVersion: expect.stringMatching(/^\d+_/) });
      expect(v.integrations.map((i: { key: string }) => i.key)).toEqual(['sms', 'email', 'payment', 'files', 'backup']);
      const by = Object.fromEntries(v.integrations.map((i: { key: string }) => [i.key, i]));
      expect(by.sms).toMatchObject({ status: 'test', configuredIn: 'env' });
      expect(by.email).toMatchObject({ status: 'missing' });
      expect(by.payment).toMatchObject({ status: 'test', manage: 'finance-settings' });
      expect(by.backup).toMatchObject({ status: 'off', manage: 'backup', secrets: [{ name: 'BACKUP_DIR', set: true }] });
      for (const i of v.integrations) for (const s of i.secrets) expect(Object.keys(s).sort()).toEqual(['name', 'set']);
    } finally {
      delete process.env.FILES_S3_SECRET_ACCESS_KEY;
    }
  });
});

describe('in-app notifications (P-69)', () => {
  const uniq = () => `09${String(Date.now()).slice(-6)}${Math.floor(Math.random() * 900 + 100)}`;
  async function registered(name: string) {
    const mobile = uniq();
    await clearOtp(mobile);
    await http().post('/auth/otp/request').send({ mobile, purpose: 'register' }).expect(200);
    const res = await http().post('/auth/register').send({ fullName: 'عضو اول', companyName: name, mobile, code: '11111' }).expect(200);
    return { mobile, cookie: ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('radar_session='))!.split(';')[0]! };
  }

  it('company members hear support; the assignee hears the company; each person reads and marks only their own', async () => {
    const a = await registered(`[آزمایشی] شرکت اعلان ${Date.now()}`);
    const companyId = (await prisma.client.companyMember.findFirstOrThrow({ where: { user: { mobile: a.mobile } } })).companyId;
    const second = await prisma.client.user.create({ data: { mobile: uniq(), fullName: 'عضو دوم', roles: { create: { role: 'company_member' } } } });
    await prisma.client.companyMember.create({ data: { companyId, userId: second.id } });
    const b = await signIn(second.mobile);
    const agent = await signIn('09000000024');
    const agentId = (await http().get('/me').set('Cookie', agent).expect(200)).body.id;

    const empty = (await http().get('/me/notifications/summary').query({ audience: 'company' }).set('Cookie', a.cookie).expect(200)).body;
    expect(empty).toEqual({ unread: 0, latest: [] });
    await http().get('/me/notifications/summary').set('Cookie', a.cookie).expect(400);

    const cats = (await http().get('/workspace/company/support').set('Cookie', a.cookie).expect(200)).body.categories;
    const t = (await http().post('/workspace/company/support').set('Cookie', a.cookie).send({ categoryId: cats[0].id, subject: 'ورود به دوره ممکن نیست', body: 'پس از پرداخت دوره باز نمی‌شود.' }).expect(201)).body;
    // Support replies (and so takes the ticket): both members hear it, the agent does not hear their own action.
    await http().post(`/admin/support/tickets/${t.id}/messages`).set('Cookie', agent).send({ body: 'دسترسی باز شد؛ دوباره امتحان کنید.', status: 'waiting_user' }).expect(200);
    for (const cookie of [a.cookie, b]) {
      const s = (await http().get('/me/notifications/summary').query({ audience: 'company' }).set('Cookie', cookie).expect(200)).body;
      // A reply that also sets the status is one notification, not two.
      expect(s.unread).toBe(1);
      expect(s.latest.map((n: { type: string }) => n.type)).toEqual(['ticket.replied']);
      expect(s.latest[0]).toMatchObject({ read: false, ref: { kind: 'ticket', id: t.id, companyId } });
      expect(s.latest.find((n: { type: string }) => n.type === 'ticket.replied').body).toBe('پشتیبانی به تیکت «ورود به دوره ممکن نیست» پاسخ داد.');
    }
    expect((await http().get('/me/notifications/summary').query({ audience: 'staff' }).set('Cookie', agent).expect(200)).body.latest.filter((n: { ref: { id: string } }) => n.ref.id === t.id)).toEqual([]);

    // The company writes back: the assignee hears it in the staff workspaces, not the company one.
    await http().post(`/workspace/company/support/${t.id}/messages`).set('Cookie', b).send({ body: 'درست شد، ممنون.' }).expect(200);
    const staff = (await http().get('/me/notifications').query({ audience: 'staff' }).set('Cookie', agent).expect(200)).body;
    const mine = staff.items.find((n: { ref: { id: string } }) => n.ref.id === t.id);
    expect(mine).toMatchObject({ type: 'ticket.company_replied', title: 'پاسخ تازه از شرکت', read: false });
    expect((await prisma.client.notification.count({ where: { userId: agentId, refId: t.id, audience: 'company' } }))).toBe(0);
    // b's own reply tells b nothing new; a hears nothing about it either (company replies are for support).
    expect((await http().get('/me/notifications/summary').query({ audience: 'company' }).set('Cookie', b).expect(200)).body.unread).toBe(1);
    // Support moves the ticket on: a status change on its own is a notification.
    const cur = (await http().get(`/admin/support/tickets/${t.id}`).set('Cookie', agent).expect(200)).body;
    await http().put(`/admin/support/tickets/${t.id}`).set('Cookie', agent).send({ status: 'in_progress', version: cur.version }).expect(200);

    // Marking: only one's own; read-all for one workspace; the unread filter.
    const aList = (await http().get('/me/notifications').query({ audience: 'company' }).set('Cookie', a.cookie).expect(200)).body;
    expect(aList).toMatchObject({ total: 2, unread: 2, page: 1 });
    await http().post(`/me/notifications/${aList.items[0].id}/read`).set('Cookie', b).expect(404);
    await http().post(`/me/notifications/${aList.items[0].id}/read`).set('Cookie', a.cookie).expect(204);
    const unread = (await http().get('/me/notifications').query({ audience: 'company', unread: '1' }).set('Cookie', a.cookie).expect(200)).body;
    expect(unread).toMatchObject({ total: 1, unread: 1 });
    await http().post('/me/notifications/read-all').query({ audience: 'company' }).set('Cookie', a.cookie).expect(204);
    expect((await http().get('/me/notifications/summary').query({ audience: 'company' }).set('Cookie', a.cookie).expect(200)).body.unread).toBe(0);
    expect((await http().get('/me/notifications/summary').query({ audience: 'company' }).set('Cookie', b).expect(200)).body).toMatchObject({ unread: 2, latest: [{ type: 'ticket.status' }, { type: 'ticket.replied' }] });
  });

  it('turns domain events into notifications without the actor, and ignores events it has no template for', async () => {
    const { NotificationsService } = await import('../src/modules/notifications/notifications.service.js');
    const svc = app.get(NotificationsService);
    const a = await registered(`[آزمایشی] شرکت رویداد ${Date.now()}`);
    const member = await prisma.client.companyMember.findFirstOrThrow({ where: { user: { mobile: a.mobile } } });
    const coach = (await http().get('/me').set('Cookie', await signIn('09000000011')).expect(200)).body.id;
    const ref = { kind: 'event', id: '00000000-0000-4000-8000-0000000000e1' };
    expect(await svc.deliver({ type: 'unknown.thing', actorId: null, audience: { companyIds: [member.companyId] }, ref, subject: 'x' })).toBe(0);
    // A meeting the coach set up with the company: the coach (actor) is left out, the member hears it.
    expect(await svc.deliver({ type: 'event.created', actorId: coach, audience: { userIds: [coach], companyIds: [member.companyId] }, ref, subject: 'جلسه‌ی آشنایی' })).toBe(1);
    // A meeting someone else set: the coach hears it in the staff workspaces.
    expect(await svc.deliver({ type: 'event.cancelled', actorId: null, audience: { userIds: [coach, member.userId], companyIds: [member.companyId] }, ref, subject: 'جلسه‌ی آشنایی' })).toBe(2);
    const rows = await prisma.client.notification.findMany({ where: { refId: ref.id }, orderBy: { createdAt: 'asc' } });
    expect(rows.map((r) => [r.userId === coach ? 'coach' : 'member', r.audience, r.type])).toEqual(
      expect.arrayContaining([['member', 'company', 'event.created'], ['member', 'company', 'event.cancelled'], ['coach', 'staff', 'event.cancelled']]),
    );
    expect(rows.find((r) => r.type === 'event.cancelled')!.body).toBe('جلسه‌ی «جلسه‌ی آشنایی» لغو شد.');
  });
  it('admins change wording and channels per type; new notifications use them, SMS without a provider is recorded as not sent (P-70)', async () => {
    const admin = await signIn('09000000021');
    const agent = await signIn('09000000024');
    await http().get('/admin/notifications/settings').set('Cookie', await signIn('09000000011')).expect(403);
    let v = (await http().get('/admin/notifications/settings').set('Cookie', admin).expect(200)).body;
    expect(v).toMatchObject({ canManage: true, channels: { sms: { live: false }, email: { live: false } } });
    expect(v.items.length).toBe(18);
    const row = v.items.find((i: { type: string }) => i.type === 'ticket.replied');
    expect(row).toMatchObject({ enabled: true, isDefault: true, sms: false, version: 0, group: 'پشتیبانی' });
    await http().put('/admin/notifications/settings/nope.nope').set('Cookie', admin).send({ ...row, version: 0 }).expect(400);
    await http().put('/admin/notifications/settings/ticket.replied').set('Cookie', admin).send({ enabled: true, title: 'کم', body: 'کوتاه', sms: false, email: false, version: 0 }).expect(400);
    const edit = { enabled: true, title: 'پاسخ پشتیبانی رسید', body: 'کارشناس پشتیبانی به «{subject}» پاسخ داد؛ برای دیدن آن وارد شوید.', sms: true, email: false };
    v = (await http().put('/admin/notifications/settings/ticket.replied').set('Cookie', admin).send({ ...edit, version: 0 }).expect(200)).body;
    expect(v.items.find((i: { type: string }) => i.type === 'ticket.replied')).toMatchObject({ ...edit, isDefault: false, version: 1, updatedBy: expect.any(String) });
    await http().put('/admin/notifications/settings/ticket.replied').set('Cookie', admin).send({ ...edit, sms: false, version: 0 }).expect(409);
    const log = (await http().get('/admin/reports/activity').query({ group: 'notification' }).set('Cookie', admin).expect(200)).body;
    expect(log.items[0]).toMatchObject({ action: 'notification.setting_updated' });

    // A new reply uses the new words; the SMS copy is recorded as not sent while no provider is connected.
    const a = await registered(`[آزمایشی] شرکت قالب اعلان ${Date.now()}`);
    const cats = (await http().get('/workspace/company/support').set('Cookie', a.cookie).expect(200)).body.categories;
    const t = (await http().post('/workspace/company/support').set('Cookie', a.cookie).send({ categoryId: cats[0].id, subject: 'گواهی دوره صادر نشد', body: 'دوره تمام شده ولی گواهی نمی‌بینیم.' }).expect(201)).body;
    await http().post(`/admin/support/tickets/${t.id}/messages`).set('Cookie', agent).send({ body: 'گواهی صادر شد.' }).expect(200);
    const s = (await http().get('/me/notifications/summary').query({ audience: 'company' }).set('Cookie', a.cookie).expect(200)).body;
    expect(s.latest[0]).toMatchObject({ title: 'پاسخ پشتیبانی رسید', body: 'کارشناس پشتیبانی به «گواهی دوره صادر نشد» پاسخ داد؛ برای دیدن آن وارد شوید.' });
    const h = (await http().get('/admin/notifications/history').query({ type: 'ticket.replied' }).set('Cookie', admin).expect(200)).body;
    expect(h.items[0]).toMatchObject({ type: 'ticket.replied', recipient: 'عضو اول', audience: 'company', readAt: null, deliveries: [{ channel: 'sms', status: 'skipped', detail: 'سرویس پیامک هنوز وصل نشده است.' }] });
    expect(h.types).toHaveLength(18);

    // Turned off: no new notifications of that type. Then back to the defaults for the other tests.
    v = (await http().put('/admin/notifications/settings/ticket.replied').set('Cookie', admin).send({ ...edit, enabled: false, version: 1 }).expect(200)).body;
    await http().post(`/admin/support/tickets/${t.id}/messages`).set('Cookie', agent).send({ body: 'پیگیری دوم.' }).expect(200);
    expect((await http().get('/me/notifications/summary').query({ audience: 'company' }).set('Cookie', a.cookie).expect(200)).body.unread).toBe(1);
    await http().put('/admin/notifications/settings/ticket.replied').set('Cookie', admin).send({ enabled: true, title: row.defaults.title, body: row.defaults.body, sms: false, email: false, version: 2 }).expect(200);
    expect((await http().get('/admin/notifications/settings').set('Cookie', admin).expect(200)).body.items.find((i: { type: string }) => i.type === 'ticket.replied')).toMatchObject({ isDefault: true, version: 3 });
  });

  it('announcements reach every member of participating companies once and stay in their history (P-71)', async () => {
    const admin = await signIn('09000000021');
    await http().get('/admin/announcements').set('Cookie', await signIn('09000000011')).expect(403);
    const before = (await http().get('/admin/announcements').set('Cookie', admin).expect(200)).body;
    expect(before.canManage).toBe(true);
    const target = before.programs.find((p: { participants: number }) => p.participants > 0);
    expect(target).toBeTruthy();
    const empty = before.programs.find((p: { participants: number }) => p.participants === 0);
    await http().post('/admin/announcements').set('Cookie', admin).send({ title: 'کم', body: 'کوتاه', programId: target.id }).expect(400);
    if (empty) await http().post('/admin/announcements').set('Cookie', admin).send({ title: 'اطلاعیه‌ی بی‌گیرنده', body: 'این اطلاعیه نباید فرستاده شود چون گیرنده ندارد.', programId: empty.id }).expect(403);
    const title = `جلسه‌ی عمومی ماه آینده ${Date.now()}`;
    const after = (await http().post('/admin/announcements').set('Cookie', admin).send({ title, body: 'جلسه‌ی عمومی همه‌ی تیم‌ها پنج‌شنبه‌ی آینده برگزار می‌شود؛ جزئیات در تقویم.', programId: target.id }).expect(201)).body;
    expect(after.items[0]).toMatchObject({ title, program: target.title, companies: target.participants, createdBy: expect.any(String) });
    // An accepted company in that program sees it, and has a notification for it.
    const company = await signIn('09000000003');
    const list = (await http().get('/workspace/company/announcements').set('Cookie', company).expect(200)).body;
    const mine = list.items.find((a: { title: string }) => a.title === title);
    if (mine) {
      const n = await prisma.client.notification.findFirst({ where: { refId: mine.id, type: 'announcement.published' } });
      expect(n?.body).toBe(`«${title}»`);
    }
    expect(await prisma.client.notification.count({ where: { refId: after.items[0].id } })).toBe(after.items[0].people);
    // Sent once, kept as sent.
    await expect(prisma.client.announcement.update({ where: { id: after.items[0].id }, data: { title: 'x' } })).rejects.toThrow();
    await http().get('/workspace/company/announcements').set('Cookie', await signIn('09000000011')).expect(403);
  });
});

describe('admin dashboard (8.2a)', () => {
  it('shows each area only to admins allowed to see it, collects pending actions, and is closed to other roles', async () => {
    const keys = (b: { widgets: { key: string }[] }) => b.widgets.map((w) => w.key).sort();
    const superAdmin = await http().get('/admin/dashboard').set('Cookie', await signIn('09000000021')).expect(200);
    expect(keys(superAdmin.body)).toEqual(['acceleration', 'activity', 'admission', 'announcements', 'calendar', 'companies', 'contact', 'finance', 'partners', 'programs', 'support']);
    expect(superAdmin.body.failed).toEqual([]);
    for (const w of superAdmin.body.widgets) {
      expect(w.title).toBeTruthy();
      expect(w.href).toMatch(/^\/admin/);
      for (const m of w.metrics) expect(Number.isInteger(m.value)).toBe(true);
    }
    // Every listed action comes from an action metric above zero.
    for (const a of superAdmin.body.actions) expect(a.value).toBeGreaterThan(0);

    // A new contact message shows up as pending work.
    const msg = await prisma.client.contactMessage.create({ data: { name: 'آزمون داشبورد', phone: '09120000000', topic: 'other', message: 'پیام آزمایشی برای داشبورد مدیر.' } });
    try {
      const after = await http().get('/admin/dashboard').set('Cookie', await signIn('09000000021')).expect(200);
      expect(after.body.actions.find((a: { label: string }) => a.label === 'پیام تماس خوانده‌نشده')?.value).toBeGreaterThan(0);
    } finally {
      await prisma.client.contactMessage.delete({ where: { id: msg.id } });
    }

    // Profiles see only their areas: finance admin → finance; support agent → support and announcements.
    const finance = await http().get('/admin/dashboard').set('Cookie', await signIn('09000000022')).expect(200);
    expect(keys(finance.body)).toEqual(['finance']);
    const support = await http().get('/admin/dashboard').set('Cookie', await signIn('09000000024')).expect(200);
    expect(keys(support.body)).toEqual(['announcements', 'support']);

    await http().get('/admin/dashboard').set('Cookie', await signIn('09000000011')).expect(403);
    await http().get('/admin/dashboard').set('Cookie', await signIn('09000000003')).expect(403);
  });
});

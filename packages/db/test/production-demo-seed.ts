import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { normalizeMobile } from '@radar/contracts';
import { createPrismaClient } from '../src/index.js';
import { applyBaseline } from '../src/baseline.js';

const url = process.env.DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith('_demo_test')) throw new Error('Production demo test requires an isolated _demo_test database');
const db = createPrismaClient(url);
const run = (enabled: boolean, demo: boolean) => {
  const env = { ...process.env, APP_ENV: 'production', NODE_ENV: 'production', SEED_PRODUCTION_DEMO_ON_START: enabled ? 'true' : 'false' };
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/seed.ts', ...(demo ? ['--production-demo'] : [])], { env, encoding: 'utf8' });
  assert.ifError(result.error);
  return result;
};
try {
  await applyBaseline(db);
  const realUser = await db.user.create({ data: { mobile: '09000000021', fullName: 'Existing real user' } });
  const admin = await db.user.create({ data: { mobile: '09120000000', fullName: 'Existing real admin' } });
  await db.roleAssignment.create({ data: { userId: admin.id, role: 'super_admin' } });
  const realProgram = await db.program.create({ data: { title: 'Existing real program', slug: 'existing-real-program' } });
  const realCompany = await db.company.create({ data: { name: 'Existing real company' } });
  await db.faqItem.create({ data: { question: 'Existing FAQ', answer: 'Keep', published: true } });
  await db.article.create({ data: { slug: 'existing-article', title: 'Existing article', excerpt: 'Keep', body: 'Keep', type: 'news' } });
  await db.publicResource.create({ data: { title: 'Existing resource', summary: 'Keep', kind: 'link', href: '/faq' } });

  const cmsSnapshot = async () => ({
    faq: await db.faqItem.findMany({ orderBy: { id: 'asc' } }),
    articles: await db.article.findMany({ orderBy: { id: 'asc' } }),
    resources: await db.publicResource.findMany({ orderBy: { id: 'asc' } }),
  });
  const cmsBefore = await cmsSnapshot();

  assert.notEqual(run(false, false).status, 0, 'full development seed must fail in Production');
  assert.notEqual(run(false, true).status, 0, 'Production demo seed requires explicit opt-in');
  const collision = await db.program.create({ data: { title: 'Reserved slug already in use', slug: 'sample-acceleration' } });
  assert.notEqual(run(true, true).status, 0, 'collision must cancel import');
  assert.equal(await db.user.count(), 2);
  assert.equal(await db.formTemplate.count(), 0);
  assert.equal(await db.program.count(), 2);
  assert.equal(await db.auditLog.count({ where: { action: 'system.production_demo_seeded.v1' } }), 0);
  await db.program.delete({ where: { id: collision.id } });

  const first = run(true, true);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(await db.user.count(), 16);
  assert.equal(await db.company.count(), 5);
  assert.equal(await db.program.count(), 5);
  assert.equal(await db.formTemplate.count(), 8);
  assert.equal(await db.formVersion.count(), 8);
  assert.equal(await db.enrollment.count(), 4);
  const users = await db.user.findMany({ where: { mobile: { startsWith: 'demo-user-' } } });
  assert.equal(users.length, 14);
  assert(users.every(u => u.status === 'inactive' && normalizeMobile(u.mobile) === null));
  assert.equal(await db.roleAssignment.count({ where: { userId: realUser.id } }), 0, 'never elevate the original mobile owner');
  assert.deepEqual(await db.user.findUniqueOrThrow({ where: { id: realUser.id } }), realUser);
  assert.deepEqual(await db.program.findUniqueOrThrow({ where: { id: realProgram.id } }), realProgram);
  assert.deepEqual(await db.company.findUniqueOrThrow({ where: { id: realCompany.id } }), realCompany);
  assert.equal(await db.program.count({ where: { applyUntil: { not: null } } }), 0, 'no test calls open for real applications');
  assert.deepEqual(await cmsSnapshot(), cmsBefore, 'all existing CMS records must remain unchanged');
  assert.equal(await db.auditLog.count({ where: { action: 'system.production_demo_seeded.v1' } }), 1);

  const sample = await db.program.findUniqueOrThrow({ where: { slug: 'sample-acceleration' } });
  await db.program.update({ where: { id: sample.id }, data: { summary: 'Edited later by admin' } });
  const second = run(true, true);
  assert.equal(second.status, 0, second.stderr);
  assert.equal(await db.program.count(), 5);
  assert.equal(await db.user.count(), 16);
  assert.equal(await db.auditLog.count({ where: { action: 'system.production_demo_seeded.v1' } }), 1);
  assert.equal((await db.program.findUniqueOrThrow({ where: { id: sample.id } })).summary, 'Edited later by admin');
  console.log('Production demo seed: opt-in, collision rollback, exact scope, inactive accounts, CMS preservation and repeat invocation verified.');
} finally {
  await db.$disconnect();
}

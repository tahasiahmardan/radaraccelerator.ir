import path from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { ACCOUNTS, signIn, TEST_CODE } from './helpers';

/** Checkpoint 4.1: company dashboard by lifecycle level, company profile and team → docs/reviews/4.1/. */
const OUT = path.resolve(import.meta.dirname, '../../../docs/reviews/4.1');
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 834, height: 1112 },
  { name: 'mobile', width: 390, height: 844 },
];
const ORIGIN = { origin: 'http://localhost:3000' };
const API = process.env.API_URL ?? 'http://localhost:4000';
const mobile = () => `09${String(Date.now()).slice(-6)}${Math.floor(Math.random() * 900 + 100)}`;

type View = { profile: Record<string, unknown>; updatedAt: string };
type Team = { members: { id: string; userId: string; fullName: string; mobile: string; role: string }[] };

async function call<T>(req: APIRequestContext, method: 'get' | 'post' | 'put' | 'delete', url: string, data?: unknown): Promise<T> {
  const res = await req[method](`/api${url}`, { data, headers: ORIGIN });
  expect(res.status(), `${method} ${url}: ${await res.text()}`).toBeLessThan(300);
  return (await res.json()) as T;
}

/** A brand-new level-1 company, signed in. */
async function register(page: Page, companyName = '[آزمایشی] شرکت تازه‌ثبت‌نام') {
  const m = mobile();
  const req = page.context().request;
  expect((await req.post(`${API}/auth/otp/request`, { data: { mobile: m, purpose: 'register' } })).status()).toBe(200);
  const res = await req.post(`${API}/auth/register`, { data: { mobile: m, code: TEST_CODE, fullName: 'سارا [آزمایشی] محمدی', companyName } });
  expect(res.status()).toBe(200);
  const cookie = res.headers()['set-cookie']?.match(/radar_session=([^;]+)/)?.[1];
  await page.context().addCookies([{ name: 'radar_session', value: cookie!, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  return m;
}

const SAMPLE = {
  legalKind: 'company',
  registrationNo: '۱۲۳۴۵',
  foundedYear: '۱۳۹۶',
  city: 'اصفهان',
  sector: '[آزمایشی] صنایع غذایی',
  products: '[آزمایشی] محصول نمونه برای دیدن صفحه؛ اطلاعات واقعی شرکت نیست.',
  businessModel: '[آزمایشی] تولید و فروش عمده به پخش‌کننده‌ها.',
  domesticMarket: '[آزمایشی] فروش در استان‌های مرکزی.',
  exportStatus: 'indirect',
  exportCountries: ['عراق', 'ارمنستان'],
  exportNote: '',
  phone: '03132123456',
  email: '',
  website: '',
  address: '[آزمایشی] اصفهان، نشانی نمونه',
};

/** Fills the profile of the signed-in member's company through the API (placeholder content only). */
async function fillProfile(req: APIRequestContext, over: Record<string, unknown> = {}) {
  const v = await call<View>(req, 'get', '/workspace/company/profile');
  const team = await call<Team>(req, 'get', '/workspace/company/team');
  const p = v.profile;
  const str = (x: unknown) => (x == null ? '' : String(x));
  const base = Object.fromEntries(Object.entries(p).map(([k, x]) => [k, Array.isArray(x) || k === 'legalKind' || k === 'exportStatus' || k === 'representativeId' ? x : str(x)]));
  return call<View>(req, 'put', '/workspace/company/profile', { profile: { ...base, ...SAMPLE, nationalId: str(p.nationalId), representativeId: team.members[0]!.userId, ...over }, expectedUpdatedAt: v.updatedAt });
}

test.describe('company workspace', () => {
  test('a new company completes its profile step by step from the dashboard', async ({ page }) => {
    await register(page);
    await page.goto('/workspace');
    await expect(page).toHaveURL(/\/workspace\/dashboard$/);
    await expect(page.getByRole('heading', { level: 2, name: 'پروفایل شرکت را کامل کنید' })).toBeVisible();
    await page.getByRole('link', { name: /تکمیل پروفایل/ }).first().click();
    await expect(page).toHaveURL(/\/workspace\/company$/);
    await page.waitForLoadState('networkidle');
    await page.locator('#p-nationalId').fill('123');
    const saveProfile = page.getByRole('button', { name: 'ذخیره‌ی پروفایل' });
    await expect(saveProfile).toHaveClass(/\bbg-accent\b/);
    await saveProfile.click();
    await expect(page.getByText('شناسه‌ی ملی ۱۱ رقم است.')).toBeVisible();
    await page.locator('#p-nationalId').fill('');
    await page.locator('#p-city').fill('اصفهان');
    await page.locator('#p-sector').fill('[آزمایشی] نساجی');
    await page.locator('#p-products').fill('[آزمایشی] پارچه‌ی نمونه');
    await page.getByLabel('صادرات غیرمستقیم (از طریق واسطه)').check();
    await page.locator('#p-country').fill('عراق');
    await page.locator('#p-country').press('Enter');
    await expect(page.getByRole('list', { name: 'کشورهای مقصد' })).toContainText('عراق');
    await saveProfile.click();
    await expect(page.getByText('ذخیره شد.')).toBeVisible();
    await page.goto('/workspace/dashboard');
    await expect(page.getByText(/قدم انجام شده/)).toBeVisible();
    await expect(page.getByText('تکمیل پروفایل').first()).toBeVisible();
  });

  test('the owner adds and removes a team member; the member cannot manage the team', async ({ page, browser }) => {
    await register(page);
    await page.goto('/workspace/company/team');
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'افزودن عضو' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'افزودن' }).click();
    await expect(dialog.getByText('نام و نام خانوادگی را کامل بنویسید.')).toBeVisible();
    const m = mobile();
    await dialog.locator('#m-name').fill('علی [آزمایشی] رضایی');
    await dialog.locator('#m-mobile').fill(m);
    await dialog.locator('#m-title').fill('مسئول صادرات');
    await dialog.getByRole('button', { name: 'افزودن' }).click();
    await expect(page.getByText('علی [آزمایشی] رضایی به تیم اضافه شد.')).toBeVisible();
    const list = page.getByRole('list', { name: 'اعضای تیم' });
    await expect(list.getByRole('listitem')).toHaveCount(2);
    await expect(list).toContainText('هنوز وارد نشده');

    const other = await browser.newPage();
    await signIn(other, m);
    await other.goto('/workspace/company/team');
    await expect(other.getByRole('list', { name: 'اعضای تیم' }).getByRole('listitem')).toHaveCount(2);
    await expect(other.getByRole('button', { name: 'افزودن عضو' })).toHaveCount(0);
    await other.close();

    await page.getByRole('button', { name: 'برداشتن علی [آزمایشی] رضایی از تیم' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'برداشتن' }).click();
    await expect(list.getByRole('listitem')).toHaveCount(1);
  });

  test('an applicant may change only contact details and sees the admission stages', async ({ page }) => {
    await signIn(page, ACCOUNTS.companyL2);
    await page.goto('/workspace/company');
    await expect(page.getByText('پروفایل درخواست ثابت مانده است')).toBeVisible();
    await expect(page.locator('#p-name')).toBeDisabled();
    await expect(page.locator('#p-phone')).toBeEnabled();
    await page.goto('/workspace/dashboard');
    await expect(page.getByRole('heading', { name: 'مراحل پذیرش این برنامه' })).toBeVisible();
    await expect(page.getByText('فرم درخواست', { exact: true })).toBeVisible();
  });

  test('staff cannot open the company workspace', async ({ page }) => {
    await signIn(page, ACCOUNTS.coach);
    await page.goto('/workspace/dashboard');
    await expect(page).not.toHaveURL(/\/workspace\//);
  });
});

test('screenshots', async ({ browser }) => {
  test.setTimeout(300_000);
  const ctxFor = async (account: string) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await signIn(page, account);
    return page;
  };
  const l1 = await ctxFor(ACCOUNTS.companyL1);
  const l2 = await ctxFor(ACCOUNTS.companyL2);
  const l3 = await ctxFor(ACCOUNTS.companyL3);
  const grad = await ctxFor(ACCOUNTS.companyGraduated);
  // Seed companies get placeholder profiles: level 1 half done, the others complete.
  await fillProfile(l1.request, { products: '', businessModel: '', domesticMarket: '', exportStatus: null, exportCountries: [], address: '' });
  await fillProfile(l3.request, { nationalId: '' , legalKind: 'team', registrationNo: '' });
  const team = await call<Team>(l3.request, 'get', '/workspace/company/team');
  if (team.members.length < 3) {
    await call(l3.request, 'post', '/workspace/company/team', { fullName: '[آزمایشی] مریم کاظمی', mobile: mobile(), title: 'مدیر بازرگانی' });
    await call(l3.request, 'post', '/workspace/company/team', { fullName: '[آزمایشی] رضا احمدی', mobile: mobile(), title: 'مسئول تولید' });
  }

  const shots: { name: string; page: Page; url: string; all?: boolean; before?: (p: Page) => Promise<void> }[] = [
    { name: 'dashboard-registered', page: l1, url: '/workspace/dashboard', all: true },
    { name: 'dashboard-applicant', page: l2, url: '/workspace/dashboard', all: true },
    { name: 'dashboard-participant', page: l3, url: '/workspace/dashboard', all: true },
    { name: 'dashboard-graduated', page: grad, url: '/workspace/dashboard' },
    { name: 'profile', page: l1, url: '/workspace/company', all: true },
    { name: 'profile-applicant', page: l2, url: '/workspace/company' },
    { name: 'team', page: l3, url: '/workspace/company/team', all: true },
    {
      name: 'team-add',
      page: l3,
      url: '/workspace/company/team',
      before: async (p) => {
        await p.getByRole('button', { name: 'افزودن عضو' }).click();
        await expect(p.getByRole('dialog')).toBeVisible();
      },
    },
  ];
  for (const theme of ['light', 'dark'] as const) {
    for (const p of [l1, l2, l3, grad]) {
      await p.request.patch('/api/me/preferences', { data: { theme }, headers: ORIGIN });
      await p.context().addCookies([{ name: 'radar_theme', value: theme, url: 'http://localhost:3000' }]);
    }
    for (const vp of VIEWPORTS) {
      for (const s of shots) {
        if (!s.all && !(theme === 'light' && (vp.name === 'desktop' || vp.name === 'mobile'))) continue;
        await s.page.setViewportSize({ width: vp.width, height: vp.height });
        await s.page.goto(s.url);
        await s.page.waitForLoadState('networkidle');
        await s.page.evaluate(() => document.fonts.ready);
        if (s.before) await s.before(s.page);
        const overflow = await s.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `${s.name} ${vp.name} has horizontal overflow`).toBeLessThanOrEqual(0);
        await s.page.screenshot({ path: `${OUT}/${s.name}--${vp.name}-${theme}.jpg`, fullPage: !s.before, type: 'jpeg', quality: 80 });
      }
    }
  }
  for (const p of [l1, l2, l3, grad]) await p.request.patch('/api/me/preferences', { data: { theme: 'light' }, headers: ORIGIN });

  // A fresh company: everything still to do, and the profile's field errors on mobile.
  const fresh = await browser.newPage();
  await register(fresh, '[آزمایشی] شرکت تازه');
  await fresh.setViewportSize({ width: 1440, height: 900 });
  await fresh.goto('/workspace/dashboard');
  await fresh.waitForLoadState('networkidle');
  await fresh.screenshot({ path: `${OUT}/dashboard-new--desktop-light.jpg`, fullPage: true, type: 'jpeg', quality: 80 });
  await fresh.setViewportSize({ width: 390, height: 844 });
  await fresh.goto('/workspace/company');
  await fresh.waitForLoadState('networkidle');
  await fresh.locator('#p-nationalId').fill('123');
  await fresh.locator('#p-website').fill('example');
  await fresh.getByRole('button', { name: 'ذخیره‌ی پروفایل' }).click();
  await expect(fresh.getByText('شناسه‌ی ملی ۱۱ رقم است.')).toBeVisible();
  await fresh.locator('#p-nationalId').scrollIntoViewIfNeeded();
  await fresh.screenshot({ path: `${OUT}/profile-errors--mobile-light.jpg`, type: 'jpeg', quality: 80 });
  await fresh.goto('/workspace/company/team');
  await fresh.waitForLoadState('networkidle');
  await fresh.screenshot({ path: `${OUT}/team-alone--mobile-light.jpg`, fullPage: true, type: 'jpeg', quality: 80 });
});

import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { ACCOUNTS, TEST_CODE } from './helpers';

/** Checkpoint 2.4: sign-up, sign-in and recovery flows, then review screenshots → docs/reviews/2.4/. */
const OUT = path.resolve(import.meta.dirname, '../../../docs/reviews/2.4');
const WEB = process.env.WEB_URL ?? 'http://localhost:3000';
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 834, height: 1112 },
  { name: 'mobile', width: 390, height: 844 },
];

/** A fresh number each run, outside the seeded 0900… test accounts. */
const freshMobile = () => `0901${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`;

async function fillDetails(page: Page, mobile: string, company = 'شرکت تست ثبت‌نام') {
  await page.getByLabel('نام و نام خانوادگی').fill('کاربر تست ثبت‌نام');
  await page.getByLabel('نام شرکت یا تیم').fill(company);
  await page.getByLabel('شماره‌ی موبایل').fill(mobile);
}

test.describe('company sign-up', () => {
  test('creates the account and lands in the company workspace at level 1', async ({ page }) => {
    await page.goto('/register');
    await fillDetails(page, freshMobile());
    await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
    await expect(page.getByRole('heading', { name: 'تأیید شماره‌ی موبایل' })).toBeVisible();
    await page.locator('#code').fill(TEST_CODE);
    await page.getByRole('button', { name: 'فعلاً نه' }).click();
    await expect(page).toHaveURL(/\/workspace(\/dashboard)?$/);
    await expect(page.getByRole('heading', { level: 2, name: 'پروفایل شرکت را کامل کنید' })).toBeVisible();
  });

  test('shows field errors in Persian before asking for a code', async ({ page }) => {
    await page.goto('/register');
    await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
    await expect(page.locator('#fullName-error')).toContainText('نام و نام خانوادگی');
    await expect(page.locator('#companyName-error')).toBeVisible();
    await expect(page.locator('#mobile-error')).toContainText('معتبر نیست');
    await expect(page.locator('#fullName')).toBeFocused();
  });

  test('an existing number is signed in unchanged and told so', async ({ page }) => {
    await page.goto('/register');
    await fillDetails(page, ACCOUNTS.companyL2, 'نام دیگری که نباید ذخیره شود');
    await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
    await page.locator('#code').fill(TEST_CODE);
    await expect(page.getByRole('heading', { name: 'این شماره از قبل حساب دارد' })).toBeVisible();
    await page.getByRole('link', { name: 'رفتن به فضای کاری' }).click();
    await expect(page).toHaveURL(/\/workspace/);
    await expect(page.getByText('شرکت آزمایشی ب (متقاضی)').first()).toBeVisible();
  });

  test('names an open program chosen on its page, and ignores unknown ones', async ({ page }) => {
    await page.goto('/register?program=next-export-acceleration');
    await expect(page.getByText('برنامه‌ای که انتخاب کردید')).toBeVisible();
    await page.goto('/register?program=no-such-program');
    await expect(page.getByText('برنامه‌ای که انتخاب کردید')).toHaveCount(0);
  });

  test('the code boxes accept a pasted code with Persian digits', async ({ page }) => {
    await page.goto('/register');
    await fillDetails(page, freshMobile());
    await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
    await page.locator('#code').focus();
    await page.evaluate(() => {
      const dt = new DataTransfer();
      dt.setData('text', '۱۱۱۱۱');
      document.getElementById('code')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await page.getByRole('button', { name: 'فعلاً نه' }).click();
    await expect(page).toHaveURL(/\/workspace(\/dashboard)?$/);
  });

  test('signed-in users are sent to their workspace', async ({ page }) => {
    await page.goto('/register');
    await fillDetails(page, freshMobile());
    await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
    await page.locator('#code').fill(TEST_CODE);
    await page.getByRole('button', { name: 'فعلاً نه' }).click();
    await expect(page).toHaveURL(/\/workspace/);
    await page.goto('/register');
    await expect(page).toHaveURL(/\/workspace/);
  });
});

test('recovery offers password reset and points to support', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('link', { name: 'رمز عبور را فراموش کرده‌اید یا کد نمی‌رسد؟' }).click();
  await expect(page.getByRole('heading', { name: 'بازیابی دسترسی' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'تماس با پشتیبانی' })).toHaveAttribute('href', '/contact');
});

test('a foreign next= is ignored after sign-in', async ({ page }) => {
  await page.goto('/login?next=//evil.example');
  await page.getByLabel('شماره‌ی موبایل').fill(ACCOUNTS.companyL1);
  await page.getByRole('button', { name: 'دریافت کد ورود' }).click();
  await page.locator('#code').fill(TEST_CODE);
  await page.getByRole('button', { name: 'فعلاً نه' }).click();
  await expect(page).toHaveURL(new RegExp('^' + WEB.replace(/[.]/g, '\\.')));
  await expect(page).toHaveURL(/\/workspace/);
});

// ── Review screenshots ──────────────────────────────────────────────────────────
async function shoot(page: Page, name: string, fullPage = false) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250); // let border and colour transitions (150ms) settle
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `${name} has horizontal overflow`).toBeLessThanOrEqual(0);
  await page.screenshot({ path: path.join(OUT, `${name}.jpg`), type: 'jpeg', quality: 80, fullPage });
}

const PAGES = [
  { id: 'login', url: '/login' },
  { id: 'register', url: '/register?program=next-export-acceleration' },
  { id: 'forgot-password', url: '/forgot-password' },
];
for (const pg of PAGES) {
  test(`screenshots ${pg.id}`, async ({ page, context }) => {
    for (const theme of ['light', 'dark']) {
      await context.addCookies([{ name: 'radar_theme', value: theme, url: WEB }]);
      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto(pg.url);
        await page.locator('main h1').waitFor();
        await shoot(page, `${pg.id}--${vp.name}-${theme}`, true);
      }
    }
  });
}

test('screenshots of the form states', async ({ page, context }) => {
  for (const theme of ['light', 'dark']) {
    for (const vp of [VIEWPORTS[0]!, VIEWPORTS[2]!]) {
      await context.addCookies([{ name: 'radar_theme', value: theme, url: WEB }]);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const tag = `${vp.name}-${theme}`;

      await page.goto('/register');
      await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
      await page.locator('#fullName-error').waitFor();
      await shoot(page, `register-errors--${tag}`, true);

      await fillDetails(page, freshMobile());
      await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
      await page.locator('#code').waitFor();
      await page.locator('#code').pressSequentially('11');
      await shoot(page, `register-code--${tag}`);

      await page.goto('/login');
      await page.getByLabel('شماره‌ی موبایل').fill(ACCOUNTS.companyL2);
      await page.getByRole('button', { name: 'دریافت کد ورود' }).click();
      await page.locator('#code').fill('99999');
      await page.locator('#auth-error').waitFor();
      await shoot(page, `login-wrong-code--${tag}`);

      await context.clearCookies();
      await context.addCookies([{ name: 'radar_theme', value: theme, url: WEB }]);
      await page.goto('/register');
      await fillDetails(page, ACCOUNTS.companyL2);
      await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
      await page.locator('#code').fill(TEST_CODE);
      await page.getByRole('heading', { name: 'این شماره از قبل حساب دارد' }).waitFor();
      await shoot(page, `register-existing--${tag}`);
      await context.clearCookies();
    }
  }
});

import { expect, test, type APIRequestContext } from '@playwright/test';
import type { BrandSettingsView } from '@radar/contracts';
import path from 'node:path';
import { readdirSync, readFileSync } from 'node:fs';
import { ACCOUNTS, signIn, TEST_CODE } from './helpers';

test('visitor is sent to login when opening a workspace', async ({ page }) => {
  await page.goto('/admin/finance');
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Ffinance/);
});

test('sign-in through the UI with Persian digits lands in the company workspace', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('شماره‌ی موبایل').fill('۰۹۰۰۰۰۰۰۰۰۱');
  await page.getByRole('button', { name: 'دریافت کد ورود' }).click();
  await expect(page.getByRole('heading', { name: 'کد ورود را وارد کنید' })).toBeVisible();
  // Real keyboard typing, rather than fill(): each key must advance focus exactly once.
  const group = page.getByRole('group', { name: 'کد تأیید' });
  const boxes = group.locator('input');
  await expect(group).toHaveAttribute('dir', 'ltr');
  await expect(boxes).toHaveCount(TEST_CODE.length);
  const first = await boxes.first().boundingBox();
  const last = await boxes.last().boundingBox();
  expect(first!.x).toBeLessThan(last!.x);
  await boxes.first().focus();
  for (const [i, digit] of [...TEST_CODE].entries()) {
    await expect(boxes.nth(i)).toBeFocused();
    await page.keyboard.press(digit);
    if (i + 1 < TEST_CODE.length) {
      await expect(boxes.nth(i)).toHaveValue(digit);
      await expect(boxes.nth(i + 1)).toBeFocused();
      await expect(boxes.nth(i + 1)).toHaveValue('');
    }
  }
  await page.getByRole('button', { name: 'فعلاً نه' }).click();
  await expect(page).toHaveURL(/\/workspace\/dashboard$/);
  await expect(page.getByRole('heading', { level: 1, name: 'سلام، خوش آمدید' })).toBeVisible();
  await expect(page.getByText(/شرکت آزمایشی الف/).first()).toBeVisible();
});

test('mobile OTP preserves LTR direction, Persian typing, deletion and paste', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login');
  await page.getByLabel('شماره‌ی موبایل').fill(ACCOUNTS.companyL2);
  await page.getByRole('button', { name: 'دریافت کد ورود' }).click();
  const group = page.getByRole('group', { name: 'کد تأیید' });
  const boxes = group.locator('input');
  await expect(boxes).toHaveCount(5);
  await expect(group).toHaveAttribute('dir', 'ltr');
  const first = await boxes.first().boundingBox();
  const last = await boxes.last().boundingBox();
  expect(first!.x).toBeLessThan(last!.x);

  await boxes.first().focus();
  await page.keyboard.insertText('۰');
  await expect(boxes.nth(0)).toHaveValue('0');
  await expect(boxes.nth(1)).toBeFocused();
  await page.keyboard.press('2');
  await expect(boxes.nth(1)).toHaveValue('2');
  await expect(boxes.nth(2)).toBeFocused();
  await boxes.nth(4).focus(); // cannot skip a hole
  await expect(boxes.nth(2)).toBeFocused();
  await boxes.nth(2).evaluate((el) => {
    const data = new DataTransfer();
    data.setData('text', '۳۴');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(boxes.nth(2)).toHaveValue('3');
  await expect(boxes.nth(3)).toHaveValue('4');
  await expect(boxes.nth(4)).toBeFocused();

  await page.keyboard.press('Backspace');
  await expect(boxes.nth(3)).toBeFocused();
  await expect(boxes.nth(3)).toHaveValue('');
  await expect(boxes.nth(2)).toHaveValue('3');
  await page.keyboard.press('ArrowLeft');
  await expect(boxes.nth(2)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(boxes.nth(3)).toBeFocused();

  // A full pasted code replaces the partial code and submits once.
  await boxes.first().focus();
  await boxes.first().evaluate((el) => {
    const data = new DataTransfer();
    data.setData('text', '۱۱۱۱۱');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await page.getByRole('button', { name: 'فعلاً نه' }).click();
  await expect(page).toHaveURL(/\/workspace\/dashboard$/);
});

test('invalid mobile shows an inline error', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('شماره‌ی موبایل').fill('123');
  await page.getByRole('button', { name: 'دریافت کد ورود' }).click();
  await expect(page.locator('#mobile-error')).toContainText('شماره‌ی موبایل معتبر نیست');
});

test('auth error icon keeps its semantic colors on hover', async ({ page, context }) => {
  for (const theme of ['light', 'dark']) {
    await context.addCookies([{ name: 'radar_theme', value: theme, url: process.env.WEB_URL ?? 'http://localhost:3000' }]);
    await page.goto('/login?demo=1');
    await page.getByRole('button', { name: 'ورود با رمز عبور' }).click();
    const icon = page.locator('#auth-error svg');
    await expect(icon).toBeVisible();
    await expect(icon).not.toHaveClass(/\bsite-glyph\b/);
    const before = await icon.evaluate(el => {
      const style = getComputedStyle(el);
      return { color: style.color, background: style.backgroundColor, shadow: style.boxShadow };
    });
    await icon.hover();
    await page.waitForTimeout(350); // the normal site hover transition is 300ms
    await expect(icon).toHaveCSS('color', before.color);
    await expect(icon).toHaveCSS('background-color', before.background);
    await expect(icon).toHaveCSS('box-shadow', before.shadow);

    // Non-error controls keep their existing site hover behavior.
    const eye = page.getByRole('button', { name: 'نمایش رمز عبور' });
    const accent = await eye.evaluate(el => {
      const probe = document.createElement('span');
      probe.style.backgroundColor = 'var(--color-accent)';
      el.appendChild(probe);
      const color = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return color;
    });
    await eye.hover();
    await expect(eye).toHaveCSS('background-color', accent);
  }
});

test('wrong code shows an error and keeps the user on the code step', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('شماره‌ی موبایل').fill(ACCOUNTS.companyL2);
  await page.getByRole('button', { name: 'دریافت کد ورود' }).click();
  await page.locator('#code').fill('99999');
  await expect(page.locator('#auth-error')).toContainText('درست نیست');
  await expect(page.getByRole('heading', { name: 'کد ورود را وارد کنید' })).toBeVisible();
});

const LANDING: [keyof typeof ACCOUNTS, RegExp, number][] = [
  ['companyL3', /\/workspace\/dashboard$/, 6],
  ['coach', /\/coach$/, 5],
  ['mentor', /\/mentor$/, 4],
  ['evaluator', /\/mentor$/, 2],
  ['council', /\/council$/, 3],
  ['superAdmin', /\/admin$/, 8],
  ['financeAdmin', /\/admin$/, 3],
];
for (const [who, url, count] of LANDING) {
  test(`${who} lands in its workspace with ${count} menu items`, async ({ page }) => {
    await signIn(page, ACCOUNTS[who]);
    await page.goto('/login');
    await expect(page).toHaveURL(url);
    await expect(page.getByRole('navigation', { name: 'منوی اصلی' }).getByRole('link')).toHaveCount(count);
  });
}

test('a company user cannot open the admin workspace by URL', async ({ page }) => {
  await signIn(page, ACCOUNTS.companyL3);
  await page.goto('/admin/users');
  await expect(page).toHaveURL(/\/workspace(\/dashboard)?$/);
});

test('level-1 company sees a gated Learning Center with a CTA to its next admission step', async ({ page }) => {
  await signIn(page, ACCOUNTS.companyL1);
  await page.goto('/workspace/program');
  await expect(page.getByRole('heading', { name: 'برنامه و آموزش' })).toBeVisible();
  await expect(page.getByText('پیش‌نمایش').first()).toBeVisible();
  // The CTA is the company's own next step (profile first, then the application), never the dashboard.
  await expect(page.getByText('قدم بعدی شما')).toBeVisible();
  const cta = page.getByRole('main').getByRole('link', { name: /تکمیل پروفایل|فرم درخواست پذیرش|ادامه‌ی درخواست/ });
  await expect(cta).toHaveAttribute('href', /^\/workspace\/company(\/application)?$/);
  await expect(cta).toHaveClass(/\bbg-accent\b/);
  await expect(page.getByRole('main').locator(':is(a, button).bg-accent:visible')).toHaveCount(1);
});

test('graduated company sees archived modules as read-only', async ({ page }) => {
  await signIn(page, ACCOUNTS.companyGraduated);
  await page.goto('/workspace/tasks');
  await expect(page.getByRole('main').getByText('بایگانی، فقط مشاهده')).toBeVisible();
});

test('a user with two roles can switch workspace', async ({ page }) => {
  await signIn(page, ACCOUNTS.coachMentor);
  await page.goto('/coach');
  await page.getByRole('button', { name: /کوچ و منتور آزمایشی/ }).click();
  await page.getByRole('menuitem', { name: 'فضای کاری منتور و ارزیاب' }).click();
  await expect(page).toHaveURL(/\/mentor$/);
});

test('theme choice is saved to the account', async ({ page }) => {
  await signIn(page, ACCOUNTS.coach);
  await page.goto('/coach');
  await page.getByRole('radio', { name: 'تیره' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.waitForTimeout(400);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('radio', { name: 'سیستم' }).click();
  await page.waitForTimeout(400);
});

test('mobile: the menu opens as a drawer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, ACCOUNTS.superAdmin);
  await page.goto('/admin');
  await page.getByRole('button', { name: 'باز کردن منو' }).click();
  const drawer = page.getByRole('dialog', { name: 'منو' });
  await expect(drawer).toBeVisible();
  await drawer.getByRole('link', { name: 'مالی و پرداخت‌ها' }).click();
  await expect(page).toHaveURL(/\/admin\/finance$/);
});

test('logout ends the session', async ({ page }) => {
  await signIn(page, ACCOUNTS.council);
  await page.goto('/council');
  await page.getByRole('button', { name: /عضو آزمایشی شورای راهبردی/ }).click();
  await page.getByRole('menuitem', { name: 'خروج از حساب' }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/council');
  await expect(page).toHaveURL(/\/login/);
});

test.describe('public home page', () => {
  test('public icon hover changes only the icon, preserving custom artwork and CTA arrows', async ({ page }) => {
    await page.goto('/');
    const tile = page.locator('section[aria-labelledby="offerings-title"] .site-icon').first();
    const { before, accent, ink } = await tile.evaluate(el => {
      const probe = document.createElement('span');
      probe.style.cssText = 'background: var(--color-accent); color: var(--color-on-accent)';
      el.appendChild(probe);
      const { backgroundColor: accent, color: ink } = getComputedStyle(probe);
      probe.remove();
      return { before: getComputedStyle(el).backgroundColor, accent, ink };
    });
    expect(before).not.toBe(accent);
    await tile.hover();
    await expect(tile).toHaveCSS('background-color', accent);
    await expect(tile.locator('svg')).toHaveCSS('color', ink);

    const faq = page.locator('section[aria-labelledby="faq-title"] button').first();
    await faq.hover();
    await expect(tile).toHaveCSS('background-color', before);
    await expect(faq.locator('svg')).toHaveCSS('background-color', accent);
    await expect(faq.locator('svg')).toHaveCSS('color', ink);

    await expect(page.locator('#offerings-title svg')).toHaveCount(0);
    // The small program badge in the hero is not a CTA. Only its links are exempt.
    const heroLinks = page.locator('section[aria-labelledby="hero-title"] a');
    await expect(heroLinks.first()).toBeVisible();
    await expect(heroLinks.locator('.site-icon, .site-glyph')).toHaveCount(0);
    const excluded = page.locator('section[aria-labelledby="journey-title"], section[aria-labelledby="closing-title"]');
    await expect(excluded).toHaveCount(2);
    await expect(excluded.locator('.site-icon, .site-glyph')).toHaveCount(0);
  });

  test('shows live content, the open program badge and roadmap, FAQ and structured data', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // The hero badge comes from the program whose application window is open (seed: upcoming test program).
    await expect(page.getByText(/ثبت‌نام «.+» باز است/)).toBeVisible();
    await expect(page.locator('#programs-title')).toHaveCount(0);
    await expect(page.locator('#journey-title')).toBeVisible();
    await expect(page.locator('section[aria-labelledby="hero-title"]').locator('#journey-title')).toHaveCount(0);
    const faq = page.getByRole('region', { name: 'سؤالات متداول' });
    const questions = faq.getByRole('button');
    await expect(questions.first()).toHaveAttribute('aria-expanded', 'true');
    await expect(questions.nth(1)).toHaveAttribute('aria-expanded', 'false');
    await questions.nth(1).click();
    await expect(questions.first()).toHaveAttribute('aria-expanded', 'false');
    await expect(questions.nth(1)).toHaveAttribute('aria-expanded', 'true');
    await questions.nth(1).press('Enter');
    await expect(faq.locator('[aria-expanded="true"]')).toHaveCount(0);
    await questions.first().click();
    await expect(faq.locator('[aria-expanded="true"]')).toHaveCount(1);
    const ld = await page.locator('script[type="application/ld+json"]').textContent();
    expect(JSON.parse(ld!)).toMatchObject({ '@type': 'Organization', name: 'رادار' });
  });

  test('primary call to action leads to registration', async ({ page }) => {
    await page.goto('/');
    await page.locator('section[aria-labelledby="hero-title"]').getByRole('link', { name: 'شروع مسیر صادرات' }).click();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('mobile menu opens, marks the current page and closes with Escape', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('button', { name: 'باز کردن منو' }).click();
    const menu = page.locator('#site-menu');
    await expect(menu.getByRole('link', { name: 'خانه' })).toHaveAttribute('aria-current', 'page');
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
  });
});

test.describe('public programs', () => {
  test('programs list card opens the program page, whose call to action starts registration', async ({ page }) => {
    await page.goto('/programs');
    const programs = page.getByRole('region', { name: 'برنامه‌های جاری و پیش رو' });
    await expect(programs.getByText('در حال ثبت‌نام')).toBeVisible();
    await expect(programs.getByText(/مهلت درخواست:/)).toBeVisible();
    await programs.getByRole('link', { name: /دوره‌ی بعدی شتاب‌دهی صادرات/ }).click();
    await expect(page).toHaveURL(/\/programs\/next-export-acceleration$/);
    await expect(page.getByRole('heading', { level: 1, name: /دوره‌ی بعدی شتاب‌دهی صادرات/ })).toBeVisible();
    await expect(page.getByText('مهلت ارسال درخواست')).toBeVisible();
    const apply = page.getByRole('link', { name: 'شروع درخواست' });
    await expect(apply).toHaveClass(/\bbg-accent\b/);
    await apply.click();
    await expect(page).toHaveURL(/\/register\?program=next-export-acceleration$/);
  });

  test('the programs page lists current and completed programs', async ({ page }) => {
    await page.goto('/programs');
    await expect(page.getByRole('link', { name: 'برنامه‌ها', exact: true }).first()).toHaveAttribute('aria-current', 'page');
    const past = page.getByRole('region', { name: 'دوره‌های برگزارشده' });
    await past.getByRole('link', { name: /دوره‌ی برگزارشده/ }).click();
    await expect(page.getByText('این دوره برگزار شده است')).toBeVisible();
    await expect(page.getByRole('link', { name: 'شروع درخواست' })).toHaveCount(0);
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
    expect(ld).toMatchObject({ '@type': 'EducationalOccupationalProgram', name: '[آزمایشی] دوره‌ی برگزارشده' });
  });

  test('an unknown program answers 404 with a way back', async ({ page }) => {
    const res = await page.goto('/programs/no-such-program');
    expect(res?.status()).toBe(404);
    await page.getByRole('link', { name: 'دیدن همه‌ی برنامه‌ها' }).click();
    await expect(page).toHaveURL(/\/programs$/);
  });
});

test.describe('public content pages', () => {
  test('only the main action uses the accent on informational pages and forms', async ({ page }) => {
    for (const path of ['/about', '/services', '/contact', '/login', '/register', '/forgot-password']) {
      await page.goto(path);
      const main = page.getByRole('main');
      const action = path === '/about' || path === '/services'
        ? main.locator('section[aria-labelledby="cta-title"] a')
        : main.locator('form button[type="submit"]');
      await expect(action).toBeVisible();
      await expect(action).toHaveClass(/\bbg-accent\b/);
      await expect(main.locator(':is(a, button).bg-accent')).toHaveCount(1);
    }
  });

  test('every page in the site menu opens with its own heading', async ({ page }) => {
    await page.goto('/');
    const footer = page.locator('footer');
    await expect(footer.locator('a[href="/contact"]')).toHaveCount(1);
    const help = footer.getByText('راهنما', { exact: true }).locator('..');
    await expect(help.getByRole('link', { name: 'تماس با ما', exact: true })).toHaveAttribute('href', '/contact');
    const labels = ['درباره ما', 'برنامه‌ها', 'خدمات', 'منابع و محتوا', 'اخبار و بلاگ', 'سؤالات متداول', 'تماس با ما'];
    for (const label of labels) {
      await page.getByRole('navigation', { name: 'منوی سایت' }).getByRole('link', { name: label, exact: true }).click();
      await expect(page.getByRole('link', { name: label, exact: true }).first()).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('main h1')).toBeVisible();
    }
  });

  test('news filter, article page and related posts', async ({ page }) => {
    await page.goto('/news');
    await page.getByRole('navigation', { name: 'نوع مطلب' }).getByRole('link', { name: 'بلاگ' }).click();
    await expect(page).toHaveURL(/\/news\?type=blog$/);
    const list = page.getByRole('list', { name: 'مطالب' });
    await expect(list.getByRole('listitem')).not.toHaveCount(0);
    await expect(list.getByText('خبر', { exact: true })).toHaveCount(0);
    await list.getByRole('link').first().click();
    await expect(page).toHaveURL(/\/news\/test-blog-/);
    await expect(page.getByRole('heading', { name: 'یادداشت‌های دیگر' })).toBeVisible();
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
    expect(ld['@type']).toBe('BlogPosting');
    expect((await page.goto('/news/test-draft'))?.status()).toBe(404);
  });

  test('FAQ answers open and close independently with the keyboard', async ({ page }) => {
    await page.goto('/faq');
    const questions = page.locator('main h3 button[aria-expanded]');
    const first = questions.first();
    await expect(first).toHaveAttribute('aria-expanded', 'false');
    const answer = page.locator(`[id="${await first.getAttribute('aria-controls')}"]`);
    await first.press('Enter');
    await expect(answer).toHaveAttribute('aria-hidden', 'false');
    await expect(answer).toBeVisible();
    await questions.nth(1).click();
    await expect(first).toHaveAttribute('aria-expanded', 'true');
    await first.press('Space');
    await expect(answer).toHaveAttribute('aria-hidden', 'true');
    await expect(answer).toBeHidden();
    await expect(questions.nth(1)).toHaveAttribute('aria-expanded', 'true');
  });

  test('FAQ search narrows the list and says when nothing matches', async ({ page }) => {
    await page.goto('/faq');
    const questions = page.locator('main h3 button[aria-expanded]');
    const all = await questions.count();
    await page.getByRole('searchbox', { name: 'جست‌وجو در سؤالات' }).fill('پیامکی');
    await expect(questions).toHaveCount(1);
    expect(all).toBeGreaterThan(1);
    await page.getByRole('searchbox', { name: 'جست‌وجو در سؤالات' }).fill('واژه‌ای که نیست');
    await expect(page.getByText(/سؤالی با «واژه‌ای که نیست» پیدا نشد/)).toBeVisible();
    await page.getByRole('button', { name: 'پاک کردن جست‌وجو' }).click();
    await expect(questions).toHaveCount(all);
  });

  test('contact page never shows invented contact details', async ({ page }) => {
    await page.goto('/contact');
    await expect(page.getByText('[جای‌گذار] از تنظیمات سایت وارد می‌شود.')).toHaveCount(4);
    await expect(page.locator('a[href^="tel:"], a[href^="mailto:"]')).toHaveCount(0);
  });

  test('resources can be filtered by kind', async ({ page }) => {
    await page.goto('/resources');
    const items = page.getByRole('list', { name: 'منابع' }).getByRole('listitem');
    const videos = items.filter({ has: page.getByText('ویدیو', { exact: true }) });
    await expect(videos.first()).toBeVisible();
    const count = await videos.count();
    expect(count).toBeLessThan(await items.count());
    await page.getByRole('navigation', { name: 'نوع منبع' }).getByRole('link', { name: 'ویدیو' }).click();
    await expect(page).toHaveURL(/kind=video/);
    await expect(items).toHaveCount(count);
    await expect(videos).toHaveCount(count);
  });
});

test('new company can set a password right after OTP and sign in without SMS', async ({ page }) => {
  const mobile = `0907${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`;
  const password = 'Abcd1234';
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/register');
  await page.getByLabel('نام و نام خانوادگی').fill('کاربر تست رمز');
  await page.getByLabel('نام شرکت یا تیم').fill('شرکت تست رمز');
  await page.getByLabel('شماره‌ی موبایل').fill(mobile);
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await expect(page.locator('#new-password')).toHaveCount(0);
  await page.locator('#code').fill(TEST_CODE);
  await expect(page.getByRole('heading', { name: 'تعیین رمز عبور' })).toBeVisible();
  await expect(page.locator('#code')).toHaveCount(0);
  await page.getByLabel(/^رمز عبور جدید/).fill(password);
  await expect(page.locator('#new-password')).toHaveAttribute('dir', 'rtl');
  await page.getByRole('button', { name: 'نمایش رمز عبور' }).first().click();
  await expect(page.locator('#new-password')).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'پنهان کردن رمز عبور' }).click();
  await expect(page.locator('#new-password')).toHaveAttribute('type', 'password');
  await page.getByLabel(/^تکرار رمز عبور/).fill(password);
  await page.getByRole('button', { name: 'ذخیره رمز عبور' }).click();
  await expect(page).toHaveURL(/\/workspace(\/dashboard)?$/);
  await page.context().clearCookies();
  await page.goto('/login');
  await page.getByRole('button', { name: 'رمز عبور', exact: true }).click();
  await page.getByLabel('شماره‌ی موبایل').fill(mobile);
  await page.getByLabel(/^رمز عبور(?:\s*\*)?$/).fill(password);
  await page.getByRole('button', { name: 'ورود با رمز عبور' }).click();
  await expect(page).toHaveURL(/\/workspace(\/dashboard)?$/);
  await page.context().clearCookies();
  await page.goto('/login');
  await page.getByLabel('شماره‌ی موبایل').fill(mobile);
  await page.getByRole('button', { name: 'دریافت کد ورود' }).click();
  await page.locator('#code').fill(TEST_CODE);
  await expect(page).toHaveURL(/\/workspace(\/dashboard)?$/);
  await expect(page.locator('#new-password')).toHaveCount(0);

  await page.context().clearCookies();
  await page.goto('/forgot-password');
  await page.getByLabel('شماره‌ی موبایل').fill(mobile);
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await expect(page.locator('#reset-password')).toHaveCount(0);
  await page.locator('#code').fill('99999');
  await expect(page.locator('#auth-error')).toBeVisible();
  await expect(page.locator('#reset-password')).toHaveCount(0);
  await page.locator('#code').fill(TEST_CODE);
  await expect(page.locator('#reset-password')).toBeVisible();
  await expect(page.locator('#code')).toHaveCount(0);
  await page.locator('#reset-password').fill('Efgh5678');
  await page.locator('#reset-confirm-password').fill('Efgh5678');
  await page.getByRole('button', { name: 'ذخیره رمز جدید' }).click();
  await expect(page.getByRole('status')).toContainText('رمز جدید ذخیره شد');
});


test('OTP cooldown follows the corrected mobile and never marks a rate limit as an invalid code', async ({ page }) => {
  for (const [path, submit, title] of [
    ['/register', 'دریافت کد تأیید', 'تأیید شماره‌ی موبایل'],
    ['/login', 'دریافت کد ورود', 'کد ورود را وارد کنید'],
    ['/forgot-password', 'دریافت کد تأیید', 'تأیید شماره موبایل'],
  ]) {
    const requested: string[] = [];
    let blocked = true;
    const endpoint = '**/api/auth/otp/request';
    await page.route(endpoint, async (route) => {
      const { mobile } = route.request().postDataJSON() as { mobile: string };
      requested.push(mobile);
      if (mobile === '09123456783' && blocked) {
        blocked = false;
        await route.fulfill({ status: 429, json: { message: 'لطفاً دوباره تلاش کنید.', retryAfter: 2 } });
      } else {
        await route.fulfill({ status: 200, json: { resendAfter: 60 } });
      }
    });
    try {
      await page.goto(path);
      if (path === '/register') {
        await page.getByLabel('نام و نام خانوادگی').fill('کاربر آزمایشی');
        await page.getByLabel('نام شرکت یا تیم').fill('شرکت آزمایشی');
      }
      const mobile = page.getByLabel('شماره‌ی موبایل');
      const send = page.getByRole('button', { name: submit, exact: true });
      const back = page.getByRole('button', { name: 'ویرایش شماره' });
      const heading = page.getByRole('heading', { name: title, exact: true });
      await mobile.fill('09123456781');
      await send.click();
      await expect(heading).toBeVisible();
      await expect(page.getByText('ارسال دوباره تا')).toBeVisible();
      await back.click();
      await mobile.fill('۰۹۱۲۳۴۵۶۷۸۱');
      await send.click();
      await expect(heading).toBeVisible();
      expect(requested).toEqual(['09123456781']);
      await back.click();
      await mobile.fill('09123456782');
      await send.click();
      await expect(heading).toBeVisible();
      expect(requested).toEqual(['09123456781', '09123456782']);
      await back.click();
      await mobile.fill('09123456783');
      await send.click();
      await expect(heading).toBeVisible();
      await expect(page.getByText(/اگر کد قبلی را دریافت کرده‌اید/)).toBeVisible();
      await expect(page.locator('#auth-error')).toHaveCount(0);
      await page.getByRole('button', { name: 'ارسال دوباره‌ی کد' }).click();
      await expect(page.getByText(/پیامک شد/)).toBeVisible();
      expect(requested).toEqual(['09123456781', '09123456782', '09123456783', '09123456783']);
    } finally {
      await page.unroute(endpoint);
    }
  }
});

test('public header shows login and signup together on small screens', async ({ page }) => {
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const header = page.locator('header').first();
    const login = header.getByRole('link', { name: 'ورود', exact: true });
    const register = header.getByRole('link', { name: 'ثبت نام', exact: true });
    await expect(login).toBeVisible();
    await expect(register).toBeVisible();
    for (const link of [login, register]) {
      const box = await link.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    }
    const a = (await login.boundingBox())!;
    const b = (await register.boundingBox())!;
    expect(Math.abs(a.y - b.y)).toBeLessThan(2);
    expect(Math.min(Math.abs(a.x + a.width - b.x), Math.abs(b.x + b.width - a.x))).toBeLessThanOrEqual(12);
    if (width < 768) {
      await header.getByRole('button', { name: 'باز کردن منو' }).click();
      await expect(page.locator('#site-menu').getByRole('link', { name: 'ورود', exact: true })).toHaveCount(0);
    }
  }
});

const BRAND_ORIGIN = { origin: 'http://localhost:3000' };
async function brandCall<T>(req: APIRequestContext, method: 'get' | 'put', url: string, data?: unknown): Promise<T> {
  const res = await req[method](`/api${url}`, { data, headers: BRAND_ORIGIN, timeout: 15_000 });
  expect(res.status(), `${method} ${url}: ${await res.text()}`).toBeLessThan(300);
  return await res.json() as T;
}

test('admin uploads an actual font and it is served to anonymous visitors', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await signIn(page, ACCOUNTS.superAdmin);
  const req = page.request;
  const before = await brandCall<BrandSettingsView>(req, 'get', '/admin/content/brand');
  const dir = path.resolve(import.meta.dirname, '../node_modules/@fontsource-variable/vazirmatn/files');
  const file = readdirSync(dir).find((name) => name.includes('arabic') && name.endsWith('.woff2'));
  expect(file).toBeDefined();
  const bytes = readFileSync(path.join(dir, file!));
  const visitor = await browser.newPage();
  try {
    await page.goto('/admin/content/brand');
    const fontInput = page.locator('#brand-font-file');
    await expect(fontInput).toBeEnabled({ timeout: 15_000 });
    await page.getByRole('checkbox', { name: 'قلم متغیر (Variable) با چند وزن در یک فایل' }).check({ timeout: 15_000 });
    await fontInput.setInputFiles({ name: file!, mimeType: 'font/woff2', buffer: bytes }, { timeout: 15_000 });
    // Assert that React received the selection rather than waiting on a disabled button.
    await expect(page.getByText(file!, { exact: true })).toBeVisible();
    const upload = page.getByRole('button', { name: 'بارگذاری و اعمال قلم' });
    await expect(upload).toBeEnabled();
    await upload.click({ timeout: 15_000 });
    await expect(page.getByText('ذخیره شد و همه‌ی بخش‌ها با این تنظیمات نشان داده می‌شوند.')).toBeVisible();
    await expect(page.locator('#brand-font')).toHaveValue('RadarCustom');
    const current = await brandCall<BrandSettingsView>(req, 'get', '/admin/content/brand');
    expect(current.tokens.fontFamily).toBe('RadarCustom');
    expect(current.tokens.customFont?.variable).toBe(true);
    expect(current.tokens.logo).toEqual(before.tokens.logo);
    const asset = await visitor.request.get('/api/branding/font/' + current.tokens.customFont!.id, { timeout: 20_000 });
    expect(asset.status()).toBe(200);
    expect(asset.headers()['content-type']).toContain('font/woff2');
    expect(await asset.body()).toEqual(bytes);
    await visitor.goto('/', { waitUntil: 'domcontentloaded' });
    expect(await visitor.evaluate(async () => Promise.race([document.fonts.load('400 16px RadarCustom', 'رادار').then((fonts) => fonts.length), new Promise<number>((_, reject) => setTimeout(() => reject(new Error('Custom font load did not finish in 20 seconds')), 20_000))]))).toBeGreaterThan(0);
    await expect(visitor.locator('html')).toHaveCSS('font-family', /RadarCustom/);
    await page.locator('#brand-font').selectOption('Vazirmatn');
    await page.getByRole('button', { name: 'ذخیره برای همه' }).click();
    await expect(page.getByText('ذخیره شد و همه‌ی بخش‌ها با این تنظیمات نشان داده می‌شوند.')).toBeVisible();
    await visitor.reload({ waitUntil: 'domcontentloaded' });
    await expect(visitor.locator('html')).not.toHaveCSS('font-family', /RadarCustom/);
  } finally {
    await visitor.close();
    const current = await brandCall<BrandSettingsView>(req, 'get', '/admin/content/brand');
    await brandCall(req, 'put', '/admin/content/brand', { brand: { ...before.tokens, fontFamily: 'Vazirmatn' }, expectedUpdatedAt: current.updatedAt });
  }
});

test('static brand font weight uploads retain the other faces and render their CSS', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await signIn(page, ACCOUNTS.superAdmin);
  const req = page.request;
  const before = await brandCall<BrandSettingsView>(req, 'get', '/admin/content/brand');
  const dir = path.resolve(import.meta.dirname, '../node_modules/@fontsource-variable/vazirmatn/files');
  const fixture = readdirSync(dir).find(name => name.includes('arabic') && name.endsWith('.woff2'))!;
  // Reuse a real font fixture with two declared static weights; verify the mapping and serving.
  const bytes = readFileSync(path.join(dir, fixture));
  const visitor = await browser.newContext({ baseURL: process.env.WEB_URL ?? 'http://localhost:3000' });
  const guest = await visitor.newPage();
  try {
    await page.goto('/admin/content/brand');
    const input = page.locator('#brand-font-file');
    await expect(input).toBeEnabled({ timeout: 15_000 });
    const variable = page.getByRole('checkbox', { name: 'قلم متغیر (Variable) با چند وزن در یک فایل' });
    await variable.uncheck();
    if (before.tokens.customFont && !before.tokens.customFont.variable) {
      await page.getByRole('checkbox', { name: 'شروع خانواده قلم جدید (جایگزینی وزن‌های قبلی)' }).check();
    }
    if (before.tokens.customFont) page.once('dialog', dialog => dialog.accept());
    for (const weight of ['400', '700']) {
      await page.locator('#brand-font-weight').selectOption(weight);
      await expect(input).toBeEnabled();
      const name = 'test-static-' + weight + '.woff2';
      await input.setInputFiles({ name, mimeType: 'font/woff2', buffer: bytes });
      await expect(page.locator('p').filter({ hasText: name })).toBeVisible();
      await page.getByRole('button', { name: 'بارگذاری و اعمال قلم' }).click();
      await expect(page.getByText('ذخیره شد و همه‌ی بخش‌ها با این تنظیمات نشان داده می‌شوند.')).toBeVisible();
      await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible();
    }
    const current = await brandCall<BrandSettingsView>(req, 'get', '/admin/content/brand');
    const font = current.tokens.customFont!;
    expect(font.variable).toBe(false);
    expect(current.tokens.fontFamily).toBe('RadarCustom');
    expect(font.weights?.['400']?.id).toBeTruthy();
    expect(font.weights?.['700']?.id).toBeTruthy();
    expect(font.weights?.['400']?.id).not.toBe(font.weights?.['700']?.id);
    expect(current.tokens.logo).toEqual(before.tokens.logo);
    for (const weight of ['400', '700'] as const) {
      const asset = await visitor.request.get('/api/branding/font/' + font.weights![weight]!.id, { timeout: 20_000 });
      expect(asset.status()).toBe(200);
      expect(await asset.body()).toEqual(bytes);
    }
    if (before.tokens.customFont?.variable) {
      expect((await visitor.request.get('/api/branding/font/' + before.tokens.customFont.id)).status()).toBe(404);
    }
    await guest.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(guest.locator('html')).toHaveCSS('font-family', /RadarCustom/);
    const css = await guest.locator('#brand-tokens').textContent();
    for (const weight of ['400', '700'] as const) {
      expect(css).toContain(`url('/api/branding/font/${font.weights![weight]!.id}');font-style:normal;font-weight:${weight};`);
    }
  } finally {
    await visitor.close();
    const current = await brandCall<BrandSettingsView>(req, 'get', '/admin/content/brand');
    await brandCall(req, 'put', '/admin/content/brand', { brand: { ...before.tokens, fontFamily: 'Vazirmatn' }, expectedUpdatedAt: current.updatedAt });
  }
});

test('uploaded official logo slots render in the intended locations', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await signIn(page, ACCOUNTS.superAdmin);
  const req = page.request;
  const slots = ['horizontal', 'vertical', 'logotype', 'symbol', 'horizontalDark', 'verticalDark', 'logotypeDark', 'symbolDark'] as const;
  const before = await brandCall<BrandSettingsView>(req, 'get', '/admin/content/brand');
  const visitor = await browser.newPage();
  const bytes = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><rect width="40" height="20" fill="#35BDD1"/></svg>');
  try {
    await page.goto('/admin/content/brand');
    for (const slot of slots) {
      const field = page.locator('#logo-' + slot);
      await expect(field).toBeEnabled({ timeout: 15_000 });
      await field.setInputFiles({ name: slot + '.svg', mimeType: 'image/svg+xml', buffer: bytes });
      const card = field.locator('xpath=ancestor::li');
      await card.getByRole('button', { name: /بارگذاری لوگو|جایگزینی لوگو/ }).click();
      await expect(card.getByRole('button', { name: /حذف لوگو/ })).toBeVisible();
      await expect(card.locator('img')).toBeVisible();
      await expect(card.locator('img')).toHaveJSProperty('complete', true);
      expect(await card.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    }
    const current = await brandCall<BrandSettingsView>(req, 'get', '/admin/content/brand');
    expect(current.tokens.fontFamily).toBe(before.tokens.fontFamily);
    const logos = current.tokens.logo;
    await visitor.setViewportSize({ width: 320, height: 844 });
    await visitor.emulateMedia({ colorScheme: 'light' });
    await visitor.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(visitor.locator('header img:visible')).toHaveAttribute('src', logos.horizontal!);
    await expect(visitor.locator('footer img:visible').first()).toHaveAttribute('src', logos.logotype!);
    await expect(visitor.locator('link[rel="icon"]')).toHaveAttribute('href', logos.symbol!);
    await expect(visitor.locator('header').getByRole('link', { name: 'ورود', exact: true })).toBeVisible();
    await expect(visitor.locator('header img:visible')).toHaveCSS('height', '50px');
    expect(await visitor.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await visitor.emulateMedia({ colorScheme: 'dark' });
    await expect(visitor.locator('header img:visible')).toHaveAttribute('src', logos.horizontalDark!);
    await expect(visitor.locator('footer img:visible').first()).toHaveAttribute('src', logos.logotypeDark!);
    await expect(visitor.locator('link[rel="icon"]')).toHaveAttribute('href', logos.symbolDark!);
    await visitor.getByRole('radio', { name: 'روشن' }).click();
    await expect(visitor.locator('header img:visible')).toHaveAttribute('src', logos.horizontal!);
    await expect(visitor.locator('link[rel="icon"]')).toHaveAttribute('href', logos.symbol!);
    await visitor.setViewportSize({ width: 1280, height: 844 });
    await visitor.goto('/login');
    // The sign-in photo panel stays dark in both themes.
    await expect(visitor.locator('aside img:visible')).toHaveAttribute('src', logos.verticalDark!);
    await visitor.getByRole('radio', { name: 'تیره' }).click();
    await expect(visitor.locator('aside img:visible')).toHaveAttribute('src', logos.verticalDark!);
    await expect(visitor.locator('aside img:visible')).toHaveCSS('height', '100px');
    await page.setViewportSize({ width: 1280, height: 844 });
    await page.goto('/admin');
    await page.getByRole('radio', { name: 'تیره' }).click();
    const sidebarLogo = page.locator('aside:visible img[data-logo-theme="dark"]:visible');
    await expect(sidebarLogo).toHaveAttribute('src', logos.horizontalDark!);
    const offset = await sidebarLogo.evaluate(img => {
      const row = img.parentElement!.getBoundingClientRect();
      const box = img.getBoundingClientRect();
      return Math.abs((box.left + box.right - row.left - row.right) / 2);
    });
    expect(offset).toBeLessThan(1);
    await page.getByRole('radio', { name: 'سیستم' }).click();
    await page.emulateMedia({ colorScheme: 'light' });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('header img:visible').first()).toHaveAttribute('src', logos.symbol!);
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('header img:visible').first()).toHaveAttribute('src', logos.symbolDark!);
  } finally {
    await visitor.close();
    for (const slot of slots) {
      const current = await brandCall<BrandSettingsView>(req, 'get', '/admin/content/brand');
      if (current.tokens.logo[slot] && current.tokens.logo[slot] !== before.tokens.logo[slot]) {
        const res = await req.delete('/api/admin/content/brand/logo/' + slot + '?' + new URLSearchParams({ expectedUpdatedAt: current.updatedAt ?? 'none' }), { headers: BRAND_ORIGIN });
        expect(res.status()).toBe(200);
      }
    }
  }
});



// One central file store, but unpublished covers and arbitrary file IDs are never public.
test('featured images upload in the create form and respect publication', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await signIn(page, ACCOUNTS.superAdmin);
  const req = page.request;
  const visitor = await browser.newContext({ baseURL: process.env.WEB_URL ?? 'http://localhost:3000' });
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/rWQAAAAASUVORK5CYII=', 'base64');
  const headers = { origin: 'http://localhost:3000', 'content-type': 'application/octet-stream' };
  try {
    await page.goto('/');
    await expect(page.locator('header').getByRole('link', { name: 'پنل کاربری', exact: true })).toBeVisible();
    const forbidden = await visitor.request.post('/api/admin/featured-images?name=test.png', { data: png, headers });
    expect([401, 403]).toContain(forbidden.status());
    const bad = await req.post('/api/admin/featured-images?name=test.png', { data: Buffer.from('not an image'), headers });
    expect(bad.status()).toBe(400);
    await page.goto('/admin/programs/new');
    await page.getByLabel('نام برنامه').fill('[آزمایشی] برنامه با تصویر شاخص');
    await expect(page.locator('#featured-image')).toBeEnabled();
    await page.locator('#featured-image').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: png });
    await expect(page.getByAltText('پیش‌نمایش تصویر شاخص')).toBeVisible();
    await page.getByRole('button', { name: 'ساخت پیش‌نویس و ادامه' }).click();
    await expect(page).toHaveURL(/\/admin\/programs\/[^/]+\/setup\?step=schedule/);
    const programId = new URL(page.url()).pathname.split('/')[3]!;
    const p = await brandCall<{ coverFileId: string; updatedAt: string }>(req, 'get', '/admin/programs/' + programId);
    expect(p.coverFileId).toBeTruthy();
    expect((await visitor.request.get('/api/featured-images/' + p.coverFileId)).status()).toBe(404);
    const image = await req.get('/api/admin/featured-images/' + p.coverFileId);
    expect(image.status()).toBe(200);
    expect(image.headers()['content-type']).toBe('image/png');
    expect(await image.body()).toEqual(png);
    await page.goto('/admin/programs/' + programId + '/setup?step=general');
    await expect(page.getByAltText('پیش‌نمایش تصویر شاخص')).toHaveAttribute('src', '/api/admin/featured-images/' + p.coverFileId);
    await page.getByRole('button', { name: 'حذف تصویر' }).click();
    await page.getByRole('button', { name: /ذخیره و ادامه/ }).click();
    await expect(page).toHaveURL(/step=schedule/);
    expect((await brandCall<{ coverFileId?: string }>(req, 'get', '/admin/programs/' + programId)).coverFileId).toBeFalsy();

    await page.goto('/admin/programs/library');
    await page.getByRole('link', { name: 'دوره‌های آموزشی' }).click();
    await page.getByRole('link', { name: 'دوره‌ی جدید' }).first().click();
    await page.getByLabel('عنوان دوره').fill('[آزمایشی] دوره با تصویر شاخص');
    await page.getByLabel('معرفی دوره').fill('معرفی دوره آموزشی آزمایشی');
    await expect(page.locator('#featured-image')).toBeEnabled();
    await page.locator('#featured-image').setInputFiles({ name: 'course.png', mimeType: 'image/png', buffer: png });
    await page.getByRole('button', { name: 'ساختن دوره' }).click();
    await expect(page.getByRole('heading', { name: '[آزمایشی] دوره با تصویر شاخص', level: 1 })).toBeVisible();
    const courseId = new URL(page.url()).pathname.split('/').pop()!;
    const c = await brandCall<{ coverFileId: string; version: number; title: string; summary: string; objectives: string[]; programIds: string[] }>(req, 'get', '/admin/learning/courses/' + courseId);
    expect(c.coverFileId).toBeTruthy();
    expect((await visitor.request.get('/api/featured-images/' + c.coverFileId)).status()).toBe(404);
    const published = await brandCall<typeof c>(req, 'put', '/admin/learning/courses/' + courseId, { ...c, status: 'published' });
    const asset = await visitor.request.get('/api/featured-images/' + c.coverFileId);
    expect(asset.status()).toBe(200);
    expect(await asset.body()).toEqual(png);
    await brandCall(req, 'put', '/admin/learning/courses/' + courseId, { ...published, status: 'archived' });
    expect((await visitor.request.get('/api/featured-images/' + c.coverFileId)).status()).toBe(404);

    const types = await brandCall<{ id: string; key: string | null }[]>(req, 'get', '/admin/calendar/types');
    const classId = types.find((t) => t.key === 'class')!.id;
    const meetingId = types.find((t) => t.key && t.key !== 'class')!.id;
    const coverResponse = await req.post('/api/admin/featured-images?name=class.png', { data: png, headers });
    expect(coverResponse.ok()).toBeTruthy();
    const cover = await coverResponse.json() as { id: string };
    const start = new Date(Date.now() + 30 * 86_400_000);
    const end = new Date(start.getTime() + 3_600_000);
    const eventBody = { title: '[آزمایشی] کلاس با تصویر شاخص', typeId: classId, startsAt: start.toISOString(), endsAt: end.toISOString(), acknowledgeConflicts: true, coverFileId: cover.id };
    const wrongType = await req.post('/api/admin/calendar/events', { data: { ...eventBody, typeId: meetingId }, headers: BRAND_ORIGIN });
    expect(wrongType.status()).toBe(400);
    const classResponse = await req.post('/api/admin/calendar/events', { data: eventBody, headers: BRAND_ORIGIN });
    expect(classResponse.ok(), await classResponse.text()).toBeTruthy();
    const event = await classResponse.json() as { id: string; version: number; coverFileId: string };
    expect(event.coverFileId).toBe(cover.id);
    expect((await visitor.request.get('/api/featured-images/' + cover.id)).status()).toBe(404);
    const classImage = await req.get('/api/admin/calendar/events/' + event.id + '/cover');
    expect(classImage.status()).toBe(200);
    expect(await classImage.body()).toEqual(png);
    expect([401, 403]).toContain((await visitor.request.get('/api/admin/calendar/events/' + event.id + '/cover')).status());
  } finally {
    await visitor.close();
  }
});


// Content-only editors use their own upload route, and scheduled covers stay private until publication.
test('news and blog featured images upload directly and follow publication', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await signIn(page, ACCOUNTS.superAdmin);
  const req = page.request;
  const visitor = await browser.newContext({ baseURL: process.env.WEB_URL ?? 'http://localhost:3000' });
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/rWQAAAAASUVORK5CYII=', 'base64');
  const headers = { origin: 'http://localhost:3000', 'content-type': 'application/octet-stream' };
  try {
    expect([401, 403]).toContain((await visitor.request.post('/api/admin/content/featured-images?name=cover.png', { data: png, headers })).status());
    const slug = 'cover-test-' + Date.now();
    await page.goto('/admin/content/news/new');
    await page.locator('#title').fill('[آزمایشی] خبر تصویردار');
    await page.locator('#slug').fill(slug);
    await page.locator('#excerpt').fill('خلاصه خبر برای آزمون تصویر شاخص');
    await page.locator('#body').fill('متن آزمایشی خبر دارای تصویر شاخص.');
    await expect(page.locator('#featured-image')).toBeEnabled();
    await page.locator('#featured-image').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: png });
    await expect(page.getByAltText('پیش‌نمایش تصویر شاخص')).toBeVisible();
    await page.getByRole('button', { name: 'ساخت مطلب' }).click();
    await expect(page.getByText('مطلب ساخته شد')).toBeVisible();
    const id = new URL(page.url()).pathname.split('/').pop()!;
    const path = '/admin/content/articles/' + id;
    const a = await brandCall<import('@radar/contracts').AdminArticle>(req, 'get', path);
    expect(a.coverFileId).toBeTruthy();
    const coverUrl = '/api/featured-images/' + a.coverFileId;
    expect((await visitor.request.get(coverUrl)).status()).toBe(404);
    const preview = await req.get('/api/admin/content/featured-images/' + a.coverFileId);
    expect(preview.status()).toBe(200);
    expect(await preview.body()).toEqual(png);
    expect((await req.get('/api/admin/featured-images/' + a.coverFileId)).status()).toBe(404);
    const scheduled = await brandCall<typeof a>(req, 'put', path, { article: { ...a, type: 'blog', status: 'published', publishedAt: new Date(Date.now() + 86400000).toISOString() }, expectedUpdatedAt: a.updatedAt });
    expect((await visitor.request.get(coverUrl)).status()).toBe(404);
    await brandCall<typeof a>(req, 'put', path, { article: { ...scheduled, status: 'published', publishedAt: new Date(Date.now() - 60000).toISOString() }, expectedUpdatedAt: scheduled.updatedAt });
    const asset = await visitor.request.get(coverUrl);
    expect(asset.status()).toBe(200);
    expect(await asset.body()).toEqual(png);
    const publicPage = await visitor.newPage();
    await publicPage.goto('/news/' + slug);
    await expect(publicPage.locator('article img')).toHaveAttribute('src', coverUrl);
    await page.goto('/admin/content/news/' + id);
    await expect(page.getByAltText('پیش‌نمایش تصویر شاخص')).toHaveAttribute('src', '/api/admin/content/featured-images/' + a.coverFileId);
    await page.getByRole('button', { name: 'حذف تصویر' }).click();
    await page.getByRole('button', { name: 'ذخیره', exact: true }).click();
    await expect.poll(async () => (await brandCall<typeof a>(req, 'get', path)).coverFileId ?? null).toBeNull();
    expect((await visitor.request.get(coverUrl)).status()).toBe(404);
    const cleared = await brandCall<typeof a>(req, 'get', path);
    await brandCall(req, 'put', path, { article: { ...cleared, status: 'archived' }, expectedUpdatedAt: cleared.updatedAt });
  } finally {
    await visitor.close();
  }
});

test('home roadmap marker stays centered in the rail while scrolling', async ({ page }) => {
  await page.goto('/');
  const roadmap = page.locator('section[aria-labelledby="journey-title"]');
  const marker = roadmap.locator('div[aria-hidden="true"] > span');
  await expect(marker).toBeAttached();
  for (const width of [390, 834, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const steps = roadmap.locator('li');
    const diameter = await steps.first().locator('button > span[aria-hidden="true"] > svg').evaluate(svg => {
      const icon = svg.parentElement!;
      return icon.offsetWidth / parseFloat(getComputedStyle(document.documentElement).fontSize);
    });
    expect(diameter).toBeCloseTo(width < 768 ? 2.45 : 3.15, 1);
    for (const step of [steps.first(), steps.last(), steps.first()]) {
      await step.evaluate((row) => row.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await expect(step.locator('[aria-current="step"]')).toBeVisible();
      const alignment = await marker.evaluate((thumb) => {
        const rail = thumb.parentElement!.getBoundingClientRect();
        const rect = thumb.getBoundingClientRect();
        return { width: rect.width, railWidth: rail.width, left: rect.left - rail.left, right: rail.right - rect.right };
      });
      expect(alignment.width).toBeGreaterThan(0);
      expect(alignment.width).toBeCloseTo(alignment.railWidth / 2, 1);
      expect(alignment.left).toBeCloseTo(alignment.right, 1);
    }
  }
});

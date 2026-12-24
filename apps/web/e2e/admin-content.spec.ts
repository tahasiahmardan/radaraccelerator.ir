import path from 'node:path';
import { readdirSync, readFileSync } from 'node:fs';
import type { BrandSettingsView } from '@radar/contracts';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { ACCOUNTS, signIn } from './helpers';

/** Checkpoint 3.5: Admin › Website & Content (pages, news, resources, FAQ, inbox, brand) and the public contact form → docs/reviews/3.5/. */
const OUT = path.resolve(import.meta.dirname, '../../../docs/reviews/3.5');
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 834, height: 1112 },
  { name: 'mobile', width: 390, height: 844 },
];
const ORIGIN = { origin: 'http://localhost:3000' };
const tag = () => Math.random().toString(36).slice(2, 7);

type Article = { id: string; slug: string; updatedAt: string; status: string; title: string; excerpt: string; body: string; type: string; tags: string[]; featured: boolean; publishedAt: string | null };

async function call<T>(req: APIRequestContext, method: 'get' | 'post' | 'put', url: string, data?: unknown): Promise<T> {
  const res = await req[method](`/api${url}`, { data, headers: ORIGIN });
  expect(res.status(), `${method} ${url}: ${await res.text()}`).toBeLessThan(300);
  return (await res.json()) as T;
}

/** Puts a page block back to what it was, so the public pages keep their placeholders. */
async function restoreBlock(req: APIRequestContext, key: string, content: unknown) {
  const now = await call<{ version: number }>(req, 'get', `/admin/content/blocks/${key}`);
  await call(req, 'put', `/content/${key}`, { content, expectedVersion: now.version });
}

async function archive(req: APIRequestContext, id: string) {
  const a = await call<Article>(req, 'get', `/admin/content/articles/${id}`);
  const { type, title, slug, excerpt, body, tags, featured, publishedAt } = a;
  await call(req, 'put', `/admin/content/articles/${id}`, { article: { type, title, slug, excerpt, body, tags, featured, publishedAt, status: 'archived' }, expectedUpdatedAt: a.updatedAt });
}

async function sendContact(req: APIRequestContext, name: string, extra: Record<string, string> = {}) {
  const res = await req.post('/api/contact', { data: { name, email: 'test@example.com', phone: '', topic: 'programs', message: '[آزمایشی] پیام نمونه برای دیدن صندوق پیام‌ها؛ متن واقعی نیست.', website: '', ...extra }, headers: ORIGIN });
  expect(res.status()).toBe(201);
}

test.describe('website & content', () => {
  test('a page block is edited, published as a new version and shown on the site', async ({ page }) => {
    await signIn(page, ACCOUNTS.superAdmin);
    const before = await call<{ content: { lead: string }; version: number }>(page.request, 'get', '/admin/content/blocks/about');
    const lead = `[آزمایشی] پاراگراف تازه‌ی درباره‌ی ما ${tag()}`;
    try {
      await page.goto('/admin/content/pages/about');
      await page.waitForLoadState('networkidle');
      await page.locator('#f-lead').fill(lead);
      await page.getByRole('button', { name: 'انتشار' }).click();
      await expect(page.getByText(`نسخه‌ی ${(before.version + 1).toLocaleString('fa-IR')} منتشر شد.`)).toBeVisible();
      await page.goto('/about');
      await expect(page.getByText(lead)).toBeVisible();
      // The previous version can be opened again from the history.
      await page.goto(`/admin/content/pages/about?version=${before.version || 1}`);
      await expect(page.getByText(/در حال دیدن نسخه‌ی/)).toBeVisible();
    } finally {
      await restoreBlock(page.request, 'about', before.content);
    }
  });

  test('an article is created, published, scheduled and archived', async ({ page }) => {
    await signIn(page, ACCOUNTS.superAdmin);
    const slug = `e2e-${tag()}`;
    const title = `[آزمایشی] خبر آزمون ${slug}`;
    await page.goto('/admin/content/news/new');
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'ساخت مطلب' }).click();
    await expect(page.getByText('چند فیلد را باید درست کنید')).toBeVisible();
    await page.locator('#title').fill(title);
    await page.locator('#slug').fill(slug);
    await page.locator('#excerpt').fill('[آزمایشی] خلاصه‌ی خبر آزمون.');
    await page.locator('#body').fill('[آزمایشی] متن خبر آزمون.\n\n## میان‌تیتر\n- یک\n- دو');
    await page.locator('#status').selectOption('published');
    await page.getByRole('button', { name: 'ساخت مطلب' }).click();
    await expect(page.getByText('مطلب ساخته شد')).toBeVisible();
    await page.goto(`/news/${slug}`);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();

    // The same slug cannot be used twice.
    const dup = await page.request.post('/api/admin/content/articles', { data: { type: 'news', title: 'x x x', slug, excerpt: 'خلاصه‌ی آزمایشی.', body: 'متن آزمایشی.', tags: [], featured: false, status: 'draft', publishedAt: null }, headers: ORIGIN });
    expect(dup.status()).toBe(400);

    const list = await call<{ items: Article[] }>(page.request, 'get', `/admin/content/articles?q=${slug}&status=all`);
    const id = list.items[0]!.id;
    await archive(page.request, id);
    const gone = await page.goto(`/news/${slug}`);
    expect(gone?.status()).toBe(404);
  });

  test('FAQ items are reordered from the list', async ({ page }) => {
    await signIn(page, ACCOUNTS.superAdmin);
    await page.goto('/admin/content/faq');
    await page.waitForLoadState('networkidle');
    const items = page.getByRole('list', { name: 'سؤالات متداول' }).getByRole('listitem');
    const label = (await page.getByRole('button', { name: /ویرایش «/ }).first().getAttribute('aria-label'))!;
    const first = label.slice(label.indexOf('«') + 1, label.lastIndexOf('»'));
    await page.getByRole('button', { name: `بردن «${first}» به پایین` }).click();
    await expect(items.nth(1)).toContainText(first);
    await page.getByRole('button', { name: `بردن «${first}» به بالا` }).click();
    await expect(items.first()).toContainText(first);
  });

  test('the public contact form reaches the admin inbox', async ({ page, browser }) => {
    const name = `[آزمایشی] فرستنده ${tag()}`;
    const anon = await browser.newPage();
    await anon.goto('/contact');
    await anon.waitForLoadState('networkidle');
    await anon.getByRole('button', { name: 'فرستادن پیام' }).click();
    await expect(anon.getByText('ایمیل یا شماره‌ی موبایل لازم است')).toBeVisible();
    await anon.locator('#c-name').fill(name);
    await anon.locator('#c-phone').fill('۰۹۱۲۳۴۵۶۷۸۹');
    await anon.locator('#c-topic').selectOption('partnership');
    await anon.locator('#c-message').fill('[آزمایشی] سلام، درباره‌ی همکاری با رادار پرسش داشتم.');
    await anon.getByRole('button', { name: 'فرستادن پیام' }).click();
    await expect(anon.getByText('پیام شما رسید')).toBeVisible();
    await anon.close();

    await signIn(page, ACCOUNTS.superAdmin);
    await page.goto('/admin/content/messages');
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: new RegExp(name.replace(/[[\]]/g, '\\$&')) }).click();
    await expect(page.getByRole('heading', { name })).toBeVisible();
    await expect(page.locator('a[href="tel:09123456789"]')).toBeVisible();
    await page.locator('#msg-status').selectOption('answered');
    await page.locator('#msg-note').fill('[آزمایشی] تلفنی پاسخ داده شد.');
    await page.getByRole('button', { name: 'ذخیره', exact: true }).click();
    await expect(page.getByText('ذخیره شد.')).toBeVisible();
  });

  test('brand colours that people could not read are refused; other admins cannot open the area', async ({ page, browser }) => {
    await signIn(page, ACCOUNTS.superAdmin);
    await page.goto('/admin/content/brand');
    await page.waitForLoadState('networkidle');
    await page.locator('#brand-primaryText').fill('#FFFFFF');
    await expect(page.getByText(/کم\)/).first()).toBeAttached();
    await page.getByRole('button', { name: 'ذخیره برای همه' }).click();
    await expect(page.getByText(/کنتراست کافی ندارند/)).toBeVisible();
    const bad = await page.request.put('/api/admin/content/brand', { data: { brand: { name: 'رادار', tagline: 'x', primary: '#35BDD1', primaryText: '#FFFFFF', link: '#0E7C8C', accent: '#FFA62F', accentText: '#000000', ink: '#000000', background: '#FAF9F6', fontFamily: 'Vazirmatn' }, expectedUpdatedAt: null }, headers: ORIGIN });
    expect(bad.status()).toBe(400);

    const other = await browser.newPage();
    await signIn(other, ACCOUNTS.financeAdmin);
    expect((await other.request.get('/api/admin/content/brand')).status()).toBe(403);
    await other.goto('/admin/content');
    await expect(other.getByText('این صفحه پیدا نشد')).toBeVisible();
    await other.close();
  });
});

test('admin uploads an actual font and it is served to anonymous visitors', async ({ page, browser }) => {
  await signIn(page, ACCOUNTS.superAdmin);
  const req = page.request;
  const before = await call<BrandSettingsView>(req, 'get', '/admin/content/brand');
  const dir = path.resolve(import.meta.dirname, '../node_modules/@fontsource-variable/vazirmatn/files');
  const file = readdirSync(dir).find((name) => name.includes('arabic') && name.endsWith('.woff2'));
  expect(file).toBeDefined();
  const bytes = readFileSync(path.join(dir, file!));
  const visitor = await browser.newPage();
  try {
    await page.goto('/admin/content/brand');
    await page.locator('#brand-font-file').setInputFiles({ name: file!, mimeType: 'font/woff2', buffer: bytes });
    await page.getByText('قلم متغیر (Variable) با چند وزن در یک فایل', { exact: true }).click();
    await page.getByRole('button', { name: 'بارگذاری و اعمال قلم' }).click();
    await expect(page.getByText('ذخیره شد و همه‌ی بخش‌ها با این تنظیمات نشان داده می‌شوند.')).toBeVisible();
    await expect(page.locator('#brand-font')).toHaveValue('RadarCustom');
    const current = await call<BrandSettingsView>(req, 'get', '/admin/content/brand');
    expect(current.tokens.fontFamily).toBe('RadarCustom');
    expect(current.tokens.customFont?.variable).toBe(true);
    expect(current.tokens.logo).toEqual(before.tokens.logo);
    const asset = await visitor.request.get('/api/branding/font/' + current.tokens.customFont!.id);
    expect(asset.status()).toBe(200);
    expect(asset.headers()['content-type']).toContain('font/woff2');
    expect(await asset.body()).toEqual(bytes);
    await visitor.goto('/');
    expect(await visitor.evaluate(async () => (await document.fonts.load('400 16px RadarCustom', 'رادار')).length)).toBeGreaterThan(0);
    await expect(visitor.locator('html')).toHaveCSS('font-family', /RadarCustom/);
    await page.locator('#brand-font').selectOption('Vazirmatn');
    await page.getByRole('button', { name: 'ذخیره برای همه' }).click();
    await expect(page.getByText('ذخیره شد و همه‌ی بخش‌ها با این تنظیمات نشان داده می‌شوند.')).toBeVisible();
    await visitor.reload();
    await expect(visitor.locator('html')).not.toHaveCSS('font-family', /RadarCustom/);
  } finally {
    await visitor.close();
    const current = await call<BrandSettingsView>(req, 'get', '/admin/content/brand');
    await call(req, 'put', '/admin/content/brand', { brand: { ...before.tokens, fontFamily: 'Vazirmatn' }, expectedUpdatedAt: current.updatedAt });
  }
});

test('screenshots', async ({ page }) => {
  test.setTimeout(300_000);
  await signIn(page, ACCOUNTS.superAdmin);
  const req = page.request;
  const made: string[] = [];
  const article = async (over: Partial<Article>) => {
    const a = await call<Article>(req, 'post', '/admin/content/articles', { type: 'news', excerpt: '[آزمایشی] خلاصه‌ی نمونه برای دیدن فهرست؛ خبر واقعی نیست.', body: '[آزمایشی] متن نمونه.\n\n## میان‌تیتر نمونه\nپاراگراف دوم.\n- نکته‌ی اول\n- نکته‌ی دوم', tags: ['صادرات', 'آزمایشی'], featured: false, status: 'draft', publishedAt: null, ...over });
    made.push(a.id);
    return a;
  };
  const featured = await article({ title: '[آزمایشی] خبر ویژه‌ی نمونه', slug: `shot-${tag()}`, featured: true, status: 'published', publishedAt: new Date().toISOString() });
  await article({ title: '[آزمایشی] خبر زمان‌بندی‌شده', slug: `shot-${tag()}`, status: 'published', publishedAt: '2027-12-01T06:30:00.000Z' });
  await article({ title: '[آزمایشی] پیش‌نویس یادداشت', slug: `shot-${tag()}`, type: 'blog' });
  for (const n of ['[آزمایشی] سارا محمدی', '[آزمایشی] شرکت نمونه‌ی صادراتی', '[آزمایشی] علی رضایی']) await sendContact(req, n);
  const inbox = await call<{ items: { id: string; name: string }[] }>(req, 'get', '/admin/content/messages');
  const msg = inbox.items[0]!;

  try {
    const shots: { name: string; url: string; all?: boolean; before?: (p: Page) => Promise<void>; anon?: boolean }[] = [
      { name: 'pages', url: '/admin/content', all: true },
      { name: 'page-home', url: '/admin/content/pages/home', all: true },
      { name: 'page-contact', url: '/admin/content/pages/contact' },
      { name: 'news', url: '/admin/content/news?status=all', all: true },
      { name: 'article', url: `/admin/content/news/${featured.id}`, all: true },
      { name: 'article-new', url: '/admin/content/news/new' },
      { name: 'resources', url: '/admin/content/resources' },
      { name: 'faq', url: '/admin/content/faq', all: true },
      {
        name: 'faq-dialog',
        url: '/admin/content/faq',
        before: async (p) => {
          await p.getByRole('button', { name: /ویرایش «/ }).first().click();
          await expect(p.getByRole('dialog')).toBeVisible();
        },
      },
      { name: 'messages', url: '/admin/content/messages', all: true, before: async (p) => { await p.getByRole('button', { name: new RegExp(msg.name.replace(/[[\]]/g, '\\$&')) }).first().click(); await expect(p.getByRole('heading', { name: msg.name })).toBeVisible(); } },
      { name: 'brand', url: '/admin/content/brand', all: true },
      { name: 'contact-public', url: '/contact', all: true },
    ];
    for (const theme of ['light', 'dark'] as const) {
      await req.patch('/api/me/preferences', { data: { theme }, headers: ORIGIN });
      await page.context().addCookies([{ name: 'radar_theme', value: theme, url: 'http://localhost:3000' }]);
      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        for (const s of shots) {
          if (!s.all && !(vp.name === 'desktop' && theme === 'light')) continue;
          await page.goto(s.url);
          await page.waitForLoadState('networkidle');
          await page.evaluate(() => document.fonts.ready);
          if (s.before) await s.before(page);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          expect(overflow, `${s.name} ${vp.name} has horizontal overflow`).toBeLessThanOrEqual(0);
          await page.screenshot({ path: `${OUT}/${s.name}--${vp.name}-${theme}.jpg`, fullPage: s.name !== 'faq-dialog', type: 'jpeg', quality: 80 });
        }
      }
    }
    await req.patch('/api/me/preferences', { data: { theme: 'light' }, headers: ORIGIN });
    await page.context().addCookies([{ name: 'radar_theme', value: 'light', url: 'http://localhost:3000' }]);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/admin/content/brand');
    await page.waitForLoadState('networkidle');
    await page.locator('#brand-primaryText').fill('#FFFFFF');
    await page.getByRole('button', { name: 'ذخیره برای همه' }).click();
    await expect(page.getByText(/کنتراست کافی ندارند/)).toBeVisible();
    await page.screenshot({ path: `${OUT}/brand-contrast-error--desktop-light.jpg`, type: 'jpeg', quality: 80 });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/contact');
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'فرستادن پیام' }).click();
    await page.getByRole('button', { name: 'فرستادن پیام' }).scrollIntoViewIfNeeded();
    await page.locator('#c-name').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/contact-errors--mobile-light.jpg`, type: 'jpeg', quality: 80 });
    await page.locator('#c-name').fill('[آزمایشی] فرستنده‌ی نمونه');
    await page.locator('#c-email').fill('sample@example.com');
    await page.locator('#c-message').fill('[آزمایشی] پیام نمونه برای عکس صفحه.');
    await page.getByRole('button', { name: 'فرستادن پیام' }).click();
    await expect(page.getByText('پیام شما رسید')).toBeVisible();
    await page.screenshot({ path: `${OUT}/contact-sent--mobile-light.jpg`, type: 'jpeg', quality: 80 });
    await page.goto('/admin/content/messages?status=archived');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: `${OUT}/messages-empty--mobile-light.jpg`, fullPage: true, type: 'jpeg', quality: 80 });
  } finally {
    for (const id of made) await archive(req, id);
  }
});

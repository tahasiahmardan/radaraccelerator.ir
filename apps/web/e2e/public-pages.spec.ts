import path from 'node:path';
import { expect, test } from '@playwright/test';

/** Checkpoint 2.3: the remaining public pages × viewport × theme → docs/reviews/2.3/. */
const OUT = path.resolve(import.meta.dirname, '../../../docs/reviews/2.3');
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 834, height: 1112 },
  { name: 'mobile', width: 390, height: 844 },
];
const PAGES = [
  { id: 'programs', url: '/programs' },
  { id: 'about', url: '/about' },
  { id: 'services', url: '/services' },
  { id: 'resources', url: '/resources' },
  { id: 'news', url: '/news' },
  { id: 'article', url: '/news/test-news-1', detail: true },
  { id: 'program', url: '/programs/next-export-acceleration', detail: true },
  { id: 'faq', url: '/faq' },
  { id: 'contact', url: '/contact' },
];

for (const pg of PAGES) {
  test(`screenshots ${pg.id}`, async ({ page, context }) => {
    for (const theme of ['light', 'dark']) {
      await context.addCookies([{ name: 'radar_theme', value: theme, url: process.env.WEB_URL ?? 'http://localhost:3000' }]);
      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto(pg.url);
        await page.locator('main h1').waitFor();
        await page.evaluate(() => document.fonts.ready);
        const hero = page.locator('section[aria-labelledby="section-heading"]');
        await expect(hero).toHaveCSS('background-color', theme === 'dark' ? 'rgb(53, 189, 209)' : 'rgb(235, 247, 250)');
        await expect(hero.locator('nav')).toHaveCount(0);
        await expect(hero.locator('h1')).toBeVisible();
        await expect(hero.locator('h1')).toHaveCSS('color', 'rgb(0, 0, 0)');
        await expect(hero.locator('p')).not.toBeEmpty();
        if (pg.detail) {
          await expect(hero.locator('svg')).toHaveCount(0);
          if (pg.id === 'article') await expect(hero.locator('time')).toBeVisible();
          if (pg.id === 'program') await expect(hero.getByText('در حال ثبت‌نام')).toBeVisible();
          const title = await hero.locator('h1').boundingBox();
          const copy = await hero.locator('p').boundingBox();
          if (vp.name === 'mobile') expect(copy!.y).toBeGreaterThanOrEqual(title!.y + title!.height);
          else expect(copy!.x + copy!.width).toBeLessThanOrEqual(title!.x);
        } else {
          await expect(hero.locator('svg[aria-hidden="true"]')).toHaveCount(1);
          const illustration = hero.locator('svg');
          await expect(illustration).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
          await expect(illustration.locator('[fill="var(--section-hero-accent)"]')).toHaveCSS('fill', 'rgb(254, 167, 48)');
          const layout = await hero.evaluate((el) => {
            const heading = el.querySelector('h1')!.getBoundingClientRect();
            const icon = el.querySelector('svg')!.getBoundingClientRect();
            const copy = el.querySelector('p')!.getBoundingClientRect();
            return {
              height: el.getBoundingClientRect().height,
              squareBounds: Math.abs(icon.width - icon.height) < 1,
              rtl: icon.left >= heading.right,
              opposite: copy.right <= heading.left,
              clipped: el.scrollHeight > el.clientHeight + 1,
            };
          });
          expect(layout.squareBounds).toBe(true);
          expect(layout.rtl).toBe(true);
          expect(layout.clipped).toBe(false);
          if (vp.name !== 'mobile') expect(layout.opposite).toBe(true);
          if (vp.name === 'desktop') expect(layout.height).toBeLessThanOrEqual(130);
        }
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `${pg.id} ${vp.name} has horizontal overflow`).toBeLessThanOrEqual(0);
        await page.screenshot({ path: path.join(OUT, `${pg.id}--${vp.name}-${theme}.jpg`), type: 'jpeg', quality: 80, fullPage: true });
      }
    }
  });
}

test('screenshot: FAQ search with no result', async ({ page, context }) => {
  await context.addCookies([{ name: 'radar_theme', value: 'light', url: process.env.WEB_URL ?? 'http://localhost:3000' }]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/faq');
  await page.getByRole('searchbox', { name: 'جست‌وجو در سؤالات' }).fill('واژه‌ای که نیست');
  await page.screenshot({ path: path.join(OUT, 'faq-no-result--mobile-light.jpg'), type: 'jpeg', quality: 80 });
});

import path from 'node:path';
import { expect, test } from '@playwright/test';

/** Checkpoint 2.1: the real home page × viewport × theme → docs/reviews/2.1/. */
const OUT = path.resolve(import.meta.dirname, '../../../docs/reviews/2.1');
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 834, height: 1112 },
  { name: 'mobile', width: 390, height: 844 },
];
// HOME_SHOT_PREFIX lets the same spec capture the empty and error states (see docs/reviews/2.1/README.md).
const PREFIX = process.env.HOME_SHOT_PREFIX ?? 'home';

test('home screenshots', async ({ page, context }) => {
  for (const theme of ['light', 'dark']) {
    await context.addCookies([{ name: 'radar_theme', value: theme, url: process.env.WEB_URL ?? 'http://localhost:3000' }]);
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      // Wait past the streamed loading skeleton.
      await page.locator('#hero-title').waitFor();
      await expect(page.locator('#programs-title')).toHaveCount(0);
      const hero = page.locator('section[aria-labelledby="hero-title"]');
      const backdrop = hero.locator('img[alt=""]');
      await expect.poll(() => backdrop.evaluate((image) => image instanceof HTMLImageElement ? image.naturalWidth : 0)).toBeGreaterThan(0);
      const journey = page.locator('#journey-title');
      await expect(journey).toBeVisible();
      const marker = page.locator('section[aria-labelledby="journey-title"] div[aria-hidden="true"] > span');
      const alignment = await marker.evaluate((thumb) => {
        const rail = thumb.parentElement!.getBoundingClientRect();
        const rect = thumb.getBoundingClientRect();
        return { width: rect.width, railWidth: rail.width, left: rect.left - rail.left, right: rail.right - rect.right };
      });
      expect(alignment.width).toBeCloseTo(alignment.railWidth / 2, 1);
      expect(alignment.left).toBeCloseTo(alignment.right, 1);
      await expect(hero.locator('#journey-title')).toHaveCount(0);
      await expect(hero.locator('h1')).toHaveCSS('color', 'rgb(0, 0, 0)');
      await expect(hero.getByRole('link').first()).toHaveCSS('color', 'rgb(0, 0, 0)');
      if (await hero.getByRole('link').count() === 2) {
        await expect(hero.getByRole('link').last()).toHaveCSS('color', 'rgb(255, 255, 255)');
      }
      await page.evaluate(() => document.fonts.ready);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `home ${vp.name} has horizontal overflow`).toBeLessThanOrEqual(0);
      await page.screenshot({ path: path.join(OUT, `${PREFIX}--${vp.name}-${theme}.jpg`), type: 'jpeg', quality: 80, fullPage: true });
    }
  }
  if (PREFIX !== 'home') return;
  // The mobile menu, open.
  await context.addCookies([{ name: 'radar_theme', value: 'light', url: process.env.WEB_URL ?? 'http://localhost:3000' }]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'باز کردن منو' }).click();
  await page.screenshot({ path: path.join(OUT, 'menu--mobile-light.jpg'), type: 'jpeg', quality: 80 });
});

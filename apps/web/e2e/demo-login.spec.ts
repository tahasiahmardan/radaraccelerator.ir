import { expect, test } from '@playwright/test';

test('demo login uses the separate username/password route without OTP', async ({ page }) => {
  await page.goto('/login?demo=1');
  await expect(page.getByRole('heading', { name: 'ورود آزمایشی رادار' })).toBeVisible();
  await page.getByLabel('شناسهٔ آزمایشی').fill('demo-user-03');
  await page.getByLabel('رمز عبور', { exact: true }).fill('invalid-demo-password');
  const responsePromise = page.waitForResponse(response => response.url().endsWith('/api/auth/demo/sign-in') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'ورود با رمز عبور' }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(401); // No demo credential has been provisioned in the development database.
  await expect(page.getByText('اطلاعات ورود معتبر نیست.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'ورود آزمایشی رادار' })).toBeVisible();
});

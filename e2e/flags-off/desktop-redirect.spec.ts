import { devices, expect, test } from '@playwright/test';

// flags-off project 預設是手機 UA（Pixel 7），桌機案例另外覆寫 userAgent
test.describe('desktopLayout off', () => {
  test('mobile UA is not redirected to goToMobile', async ({ page }) => {
    await page.goto('/discovery');
    // 導向發生在 hydration 之後，等網路靜止再斷言，否則會在導向前就通過
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(/\/discovery$/);
  });

  test.describe('desktop UA', () => {
    test.use({ userAgent: devices['Desktop Chrome'].userAgent });

    test('is redirected to goToMobile', async ({ page }) => {
      await page.goto('/discovery');
      await expect(page).toHaveURL(/\/goToMobile$/);
    });

    test('is not redirected from /error', async ({ page }) => {
      await page.goto('/error');
      await page.waitForLoadState('networkidle');
      await expect(page).toHaveURL(/\/error$/);
    });
  });
});

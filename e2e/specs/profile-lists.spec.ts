import { expect, Page, test } from '@playwright/test';
import { anonymousStorageState, buildStorageState } from '../fixtures/auth';

test.beforeEach(async ({ request }) => {
  await request.post('http://localhost:4000/__test__/reset');
});

const rowOf = (page: Page, listID: string) =>
  page.locator(`[data-testid="list-row"][data-list-id="${listID}"]`);

test.describe('profile lists (anonymous)', () => {
  test.use({ storageState: anonymousStorageState });

  test('shows the lock icon on locked lists only', async ({ page }) => {
    await page.goto('/userb');
    await expect(
      rowOf(page, '103').getByTestId('list-lock-icon')
    ).toBeVisible();
    await expect(rowOf(page, '102')).toBeVisible();
    await expect(rowOf(page, '102').getByTestId('list-lock-icon')).toHaveCount(
      0
    );
  });
});

test.describe('profile lists (owner)', () => {
  test.use({ storageState: buildStorageState() });

  test('owner sees the lock icon on an own question-locked list', async ({
    page,
  }) => {
    await page.goto('/usera');
    await expect(
      rowOf(page, '104').getByTestId('list-lock-icon')
    ).toBeVisible();
    // 隱藏名單用眼睛圖示，不顯示鎖頭
    await expect(rowOf(page, '101')).toBeVisible();
    await expect(rowOf(page, '101').getByTestId('list-lock-icon')).toHaveCount(
      0
    );
  });
});

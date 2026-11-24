import { expect, test } from '@playwright/test';
import { anonymousStorageState, buildStorageState } from '../fixtures/auth';

// 上鎖名單（mock 的 103，userb 的密碼名單）的提示與登入流程。
// 登入後的新／舊用戶分支需要 Google 登入，不在 e2e 範圍（見 tests/unit/lib/postLoginRoute.test.ts）。
const LOCKED_LIST_URL = '/userb/list/103';

test.beforeEach(async ({ request }) => {
  await request.post('http://localhost:4000/__test__/reset');
});

test.describe('anonymous reader', () => {
  test.use({ storageState: anonymousStorageState });

  // L1：未登入看得到提示；按解鎖開登入，標題是解鎖專用；關掉登入後提示重新出現
  test('L1 locked hint opens the unlock login drawer and comes back on close', async ({
    page,
  }) => {
    await page.goto(LOCKED_LIST_URL);
    const unlockButton = page.getByTestId('locked-hint-unlock');
    await expect(unlockButton).toBeVisible();

    await unlockButton.click();
    const title = page.getByTestId('login-drawer-title');
    await expect(title).toBeVisible();
    await expect(title).toHaveAttribute('data-variant', 'unlock');
    await expect(unlockButton).toBeHidden();

    await page.keyboard.press('Escape');
    await expect(title).toBeHidden();
    await expect(unlockButton).toBeVisible();
  });

  // L2：其他入口開登入時標題不變
  test('L2 login drawer keeps the default title outside the locked list', async ({
    page,
  }) => {
    await page.goto('/usera/list/100');
    await page.getByTestId('like-button').click();
    const title = page.getByTestId('login-drawer-title');
    await expect(title).toBeVisible();
    await expect(title).toHaveAttribute('data-variant', 'default');
  });
});

test.describe('logged-in reader', () => {
  test.use({ storageState: buildStorageState() });

  // L3：已登入按解鎖開解鎖頁；沒解鎖就關掉，提示重新出現
  test('L3 closing the unlock page brings the locked hint back', async ({
    page,
  }) => {
    await page.goto(LOCKED_LIST_URL);
    const unlockButton = page.getByTestId('locked-hint-unlock');
    await expect(unlockButton).toBeVisible();

    await unlockButton.click();
    const unlockPage = page.getByTestId('unlock-list-page');
    await expect(unlockPage).toBeVisible();
    await expect(unlockButton).toBeHidden();

    await page.keyboard.press('Escape');
    await expect(unlockPage).toBeHidden();
    await expect(unlockButton).toBeVisible();
  });
});

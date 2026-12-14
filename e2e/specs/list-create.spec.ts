import { expect, test, type Page, type Request } from '@playwright/test';
import { buildStorageState } from '../fixtures/auth';
import { MOCK_LIST_PASSWORD } from '../mock-server/state';

test.beforeEach(async ({ request }) => {
  await request.post('http://localhost:4000/__test__/reset');
});

// 主 build 開啟 FEATURES.listLock（playwright.config.ts），建立名單走新的 POST /creator/lists；
// 關閉時走舊 POST /lists 的情況見 e2e/flags-off/list-lock-off.spec.ts
const waitForCreate = (page: Page) =>
  page.waitForRequest(
    (req) =>
      req.method() === 'POST' &&
      new URL(req.url()).pathname === '/creator/lists'
  );

const bodyOf = (req: Request) => req.postDataJSON() as Record<string, unknown>;

test.describe('list create (logged-in)', () => {
  test.use({ storageState: buildStorageState() });

  test('creates a list and navigates to the new list page', async ({
    page,
  }) => {
    await page.goto('/list/create');
    await page.getByTestId('list-title-input').fill('My New List');
    // 底部主鈕（create = Next）→ 打開分類 drawer
    await page.getByTestId('edit-mode-save').click();
    const createRequest = waitForCreate(page);
    // drawer 內送出（categoryID 預設 0 → 不送，BE 預設「其他靈感」）
    await page.getByTestId('category-submit').click();
    const request = await createRequest;
    const body = bodyOf(request);
    expect(body.title).toBe('My New List');
    // 不送 null 與 categoryID 0；不上鎖時不送 lock
    expect(JSON.stringify(body)).not.toContain('null');
    expect(body).not.toHaveProperty('categoryID');
    expect(body).not.toHaveProperty('lock');
    await page.waitForURL(/\/usera\/list\/new-/);
    await expect(page.getByText('My New List', { exact: true })).toBeVisible();
    // 沒上鎖不顯示「名單建立成功」drawer
    await expect(page.getByText(/名單建立成功/)).toHaveCount(0);
  });

  test('shows the password on the list page once after a password lock', async ({
    page,
  }) => {
    await page.goto('/list/create');
    await page.getByTestId('list-title-input').fill('Password List');
    await page.getByTestId('list-lock-switch').click();
    await page.getByTestId('lock-type-password').click();
    await page.getByTestId('lock-config-done').click();
    await page.getByTestId('edit-mode-save').click();
    await page.getByTestId('category-submit').click();
    await page.waitForURL(/\/usera\/list\/new-/);

    const title = page.getByText('已設定密碼上鎖。名單建立成功！');
    await expect(title).toBeVisible();
    await expect(page.getByTestId('list-created-password')).toHaveText(
      MOCK_LIST_PASSWORD
    );
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(title).toHaveCount(0);

    // 只顯示一次：密碼不留在瀏覽器，重新整理後不再出現
    await page.reload();
    await expect(
      page.getByText('Password List', { exact: true })
    ).toBeVisible();
    await expect(title).toHaveCount(0);
  });

  test('creates a question-locked list with lock in the body', async ({
    page,
  }) => {
    await page.goto('/list/create');
    await page.getByTestId('list-title-input').fill('Locked List');
    await page.getByTestId('list-lock-switch').click();
    await page.getByTestId('lock-type-question').click();
    await page.getByTestId('lock-question-input').fill('  你最想去哪裡？ ');
    await page.getByTestId('lock-config-done').click();
    await page.getByTestId('edit-mode-save').click();
    const createRequest = waitForCreate(page);
    await page.getByTestId('category-submit').click();
    expect(bodyOf(await createRequest).lock).toEqual({
      method: 'question',
      question: '你最想去哪裡？',
    });
    await page.waitForURL(/\/usera\/list\/new-/);
    await expect(
      page.getByText('已設定問題上鎖。名單建立成功！')
    ).toBeVisible();
    await expect(page.getByTestId('list-created-password')).toHaveCount(0);
  });
});

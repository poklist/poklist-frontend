import { expect, Page, test } from '@playwright/test';
import { buildStorageState } from '../fixtures/auth';
import { MOCK_LIST_PASSWORD } from '../mock-server/state';

test.beforeEach(async ({ request }) => {
  await request.post('http://localhost:4000/__test__/reset');
});

test.describe('list edit (owner)', () => {
  test.use({ storageState: buildStorageState() });

  // 主 build 開啟 FEATURES.listLock：編輯送 PATCH /creator/lists/:id（舊 PUT 由 flags-off 的 F2 覆蓋）
  test('edits list title and navigates back to the list page', async ({
    page,
  }) => {
    await page.goto('/usera/list/100/edit');
    const title = page.getByTestId('list-title-input');
    await expect(title).toHaveValue('Public List');
    await title.fill('Public List Edited');
    const editRequest = page.waitForRequest(
      (req) =>
        req.method() === 'PATCH' &&
        new URL(req.url()).pathname === '/creator/lists/100'
    );
    // edit = Done，直接送出
    await page.getByTestId('edit-mode-save').click();
    const body = (await editRequest).postDataJSON() as Record<string, unknown>;
    expect(body.title).toBe('Public List Edited');
    // 上鎖設定沒變就不送 lock；也不送 resetReadPermissions 等表單專用欄位
    expect(body).not.toHaveProperty('lock');
    expect(body).not.toHaveProperty('resetReadPermissions');
    await page.waitForURL(/\/usera\/list\/100(\/|$|\?)/);
    await expect(
      page.getByText('Public List Edited', { exact: true })
    ).toBeVisible();
  });

  const waitForSettings = (page: Page, listID: string) =>
    page.waitForResponse(
      (res) => new URL(res.url()).pathname === `/creator/lists/${listID}`
    );

  const openPasswordConfig = async (page: Page) => {
    await page.getByTestId('list-lock-switch').click();
    await page.getByTestId('lock-type-password').click();
    await expect(page.getByTestId('lock-config-done')).toBeVisible();
  };

  const gotoPasswordConfig = async (page: Page, listID: string) => {
    const settings = waitForSettings(page, listID);
    await page.goto(`/usera/list/${listID}/edit`);
    await settings;
    await openPasswordConfig(page);
  };

  const lockWithQuestion = async (page: Page, listID: string) => {
    const settings = waitForSettings(page, listID);
    await page.goto(`/usera/list/${listID}/edit`);
    await settings;
    await page.getByTestId('list-lock-switch').click();
    await page.getByTestId('lock-type-question').click();
    await page.getByTestId('lock-question-input').fill('你最想去哪裡？');
    await page.getByTestId('lock-config-done').click();
  };

  test('hides the lock change options for a list that was never locked', async ({
    page,
  }) => {
    await gotoPasswordConfig(page, '101');
    await expect(page.getByTestId('lock-change-method')).toHaveCount(0);
  });

  // mock 的 104 有兩題：目前題目 1 則回覆、換掉的舊題目 2 則回覆（第 2 則是已刪除會員）。
  // 目前題目的回答撐不滿畫面，回覆列表要自己接著載入舊題目
  test('reply list shows the answers of every question', async ({ page }) => {
    const settings = waitForSettings(page, '104');
    const markRead = page.waitForRequest(
      (req) =>
        req.method() === 'POST' &&
        new URL(req.url()).pathname ===
          '/creator/lists/104/questions/question-104/answers/read'
    );
    await page.goto('/usera/list/104/edit');
    await settings;
    await page.getByTestId('lock-config-edit').click();
    await page.getByTestId('lock-reply-list').click();

    const questions = page.getByTestId('reply-question');
    await expect(questions).toHaveCount(2);
    // 題目區塊另有標籤與時間，只確認題目文字有出現
    await expect(questions.nth(0)).toContainText('Mock question?');
    await expect(questions.nth(1)).toContainText('Old mock question?');
    // createdAt 以 LocalDate 顯示（換算時區的細節由單元測試涵蓋，這裡只確認格式）
    await expect(questions.nth(0).locator('time')).toHaveText(
      /^\d{4} 年 \d{1,2} 月 \d{1,2} 日$/
    );
    const answers = page.getByTestId('reply-answer');
    await expect(answers).toHaveText([
      /Current answer/,
      /Old answer 1/,
      /Old answer 2/,
    ]);
    // 已刪除會員（第 3 則）的 userCode 為空字串，不顯示 @
    await expect(page.getByTestId('reply-answer-user-code')).toHaveText([
      '@userb',
      '@userb',
    ]);
    await expect(
      answers.nth(2).getByTestId('reply-answer-user-code')
    ).toHaveCount(0);
    await markRead;
  });

  // userb 回答了兩題，兩列的追蹤按鈕共用同一份狀態；已刪除會員沒有追蹤按鈕
  test('reply list follows an answerer from the answer row', async ({
    page,
  }) => {
    const settings = waitForSettings(page, '104');
    await page.goto('/usera/list/104/edit');
    await settings;
    await page.getByTestId('lock-config-edit').click();
    await page.getByTestId('lock-reply-list').click();

    const answers = page.getByTestId('reply-answer');
    await expect(answers).toHaveCount(3);
    const followButtons = page.getByTestId('follow-button');
    await expect(followButtons).toHaveCount(2);
    await expect(answers.nth(2).getByTestId('follow-button')).toHaveCount(0);

    // 追蹤有 5 秒防抖，送出後才確認 API
    const followRequest = page.waitForRequest(
      (req) =>
        req.method() === 'POST' &&
        new URL(req.url()).pathname === '/follow' &&
        new URL(req.url()).searchParams.get('userID') === '2',
      { timeout: 10_000 }
    );
    await followButtons.nth(0).click();
    await expect(followButtons.nth(0)).toHaveAttribute(
      'data-following',
      'true'
    );
    await expect(followButtons.nth(1)).toHaveAttribute(
      'data-following',
      'true'
    );
    await followRequest;
  });

  // 已刪除會員沒有 userCode，點擊後導向錯誤頁並顯示專用文案；其他情況維持預設文案
  test('reply list sends a deleted answerer to the error page', async ({
    page,
  }) => {
    const settings = waitForSettings(page, '104');
    await page.goto('/usera/list/104/edit');
    await settings;
    await page.getByTestId('lock-config-edit').click();
    await page.getByTestId('lock-reply-list').click();

    const answers = page.getByTestId('reply-answer');
    await expect(answers).toHaveCount(3);
    await answers.nth(2).getByTestId('reply-answer-user').click();
    await expect(page).toHaveURL(/\/error\?reason=deleted-user$/);
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(
      '此個人檔案可能已不存在或連結有誤'
    );

    await page.goto('/error');
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(
      '哎呀！網頁又在耍脾氣啦！'
    );
  });

  // 內容撐不滿畫面時會自動接著抓下一頁；抓失敗要停下來，不能一直重打 API
  test('reply list stops loading when the next page fails', async ({
    page,
  }) => {
    let oldAnswersRequests = 0;
    await page.route(
      /\/creator\/lists\/104\/questions\/question-104-old\/answers\?/,
      async (route) => {
        oldAnswersRequests += 1;
        await route.fulfill({
          status: 500,
          headers: { 'access-control-allow-origin': '*' },
          json: {},
        });
      }
    );
    const settings = waitForSettings(page, '104');
    await page.goto('/usera/list/104/edit');
    await settings;
    await page.getByTestId('lock-config-edit').click();
    await page.getByTestId('lock-reply-list').click();

    await expect(page.getByTestId('reply-answer')).toHaveText([
      /Current answer/,
    ]);
    // 每次抓取會重試一次（間隔 1 秒），給足時間讓多餘的請求出現
    await page.waitForTimeout(5000);
    expect(oldAnswersRequests).toBeGreaterThan(0);
    expect(oldAnswersRequests).toBeLessThanOrEqual(2);
  });

  // 送出失敗時要留著修改（含上鎖設定），而且可以再按一次「完成」
  test('keeps the edits when saving fails', async ({ page }) => {
    await page.route(/\/creator\/lists\/101$/, async (route) => {
      if (route.request().method() !== 'PATCH') return route.fallback();
      await route.fulfill({
        status: 500,
        headers: { 'access-control-allow-origin': '*' },
        json: {},
      });
    });
    await gotoPasswordConfig(page, '101');
    await page.getByTestId('lock-config-done').click();
    const lockSwitch = page.getByTestId('list-lock-switch');
    await expect(lockSwitch).toHaveAttribute('data-state', 'checked');
    const title = page.getByTestId('list-title-input');
    await title.fill('Edited But Failed');

    const save = page.getByTestId('edit-mode-save');
    const failed = page.waitForResponse(
      (res) => res.request().method() === 'PATCH' && res.status() === 500
    );
    await save.click();
    await failed;

    await expect(page).toHaveURL(/\/usera\/list\/101\/edit/);
    await expect(title).toHaveValue('Edited But Failed');
    await expect(lockSwitch).toHaveAttribute('data-state', 'checked');
    await expect(save).toBeEnabled();
  });

  test('shows the saved lock when coming back to the edit page', async ({
    page,
  }) => {
    // 存檔後的重抓放慢，讓它在離開編輯頁時被取消，快取留下存檔前的設定
    let isSaved = false;
    await page.route(/\/creator\/lists\/101$/, async (route) => {
      const method = route.request().method();
      if (method === 'PATCH') isSaved = true;
      if (method === 'GET' && isSaved) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      await route.fallback();
    });
    await gotoPasswordConfig(page, '101');
    await page.getByTestId('lock-config-done').click();
    await page.getByTestId('edit-mode-save').click();
    await page.waitForURL(/\/usera\/list\/101$/);

    // 用上一頁回到編輯頁（client 端導頁，保留快取）
    const settings = waitForSettings(page, '101');
    await page.goBack();
    await expect(page).toHaveURL(/\/usera\/list\/101\/edit/);
    await settings;
    await expect(page.getByTestId('list-lock-switch')).toHaveAttribute(
      'data-state',
      'checked'
    );
  });

  test('shows the password after locking an unlocked list', async ({
    page,
  }) => {
    await gotoPasswordConfig(page, '101');
    await page.getByTestId('lock-config-done').click();
    await page.getByTestId('edit-mode-save').click();
    await page.waitForURL(/\/usera\/list\/101$/);

    const title = page.getByText('已設定密碼上鎖。名單更新成功！');
    await expect(title).toBeVisible();
    await expect(page.getByTestId('list-created-password')).toHaveText(
      MOCK_LIST_PASSWORD
    );
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(title).toHaveCount(0);

    // 只顯示一次
    await page.reload();
    await expect(page.getByTestId('like-button')).toBeVisible();
    await expect(title).toHaveCount(0);
  });

  test('shows the locked drawer after locking with a question', async ({
    page,
  }) => {
    await lockWithQuestion(page, '101');
    await page.getByTestId('edit-mode-save').click();
    await page.waitForURL(/\/usera\/list\/101$/);
    await expect(
      page.getByText('已設定問題上鎖。名單更新成功！')
    ).toBeVisible();
    await expect(page.getByTestId('list-created-password')).toHaveCount(0);
  });

  test('shows the password after switching from question lock to password lock', async ({
    page,
  }) => {
    const settings = waitForSettings(page, '104');
    await page.goto('/usera/list/104/edit');
    await settings;
    await page.getByTestId('lock-config-edit').click();
    await page.getByTestId('lock-change-method').click();
    await page.getByTestId('reset-unlock-confirm').click();
    await page.getByTestId('lock-type-password').click();
    await page.getByTestId('lock-config-done').click();
    await page.getByTestId('edit-mode-save').click();
    await page.waitForURL(/\/usera\/list\/104$/);
    await expect(
      page.getByText('已設定密碼上鎖。名單更新成功！')
    ).toBeVisible();
    await expect(page.getByTestId('list-created-password')).toHaveText(
      MOCK_LIST_PASSWORD
    );
  });

  test('does not show the locked drawer when the list was already locked', async ({
    page,
  }) => {
    const settings = waitForSettings(page, '104');
    await page.goto('/usera/list/104/edit');
    await settings;
    await page.getByTestId('list-title-input').fill('Still Locked');
    await page.getByTestId('edit-mode-save').click();
    await page.waitForURL(/\/usera\/list\/104$/);
    await expect(page.getByText('Still Locked', { exact: true })).toBeVisible();
    // drawer 在名單頁 mount 時就會開；等一下再確認沒有出現
    await page.waitForTimeout(1000);
    await expect(page.getByText(/名單更新成功/)).toHaveCount(0);
  });

  test('reset drawer opens on keep and drops an unconfirmed choice', async ({
    page,
  }) => {
    await gotoPasswordConfig(page, '100');
    const keep = page.locator('[role="radio"][value="false"]');
    const reset = page.locator('[role="radio"][value="true"]');

    await page.getByTestId('lock-change-method').click();
    await expect(keep).toBeChecked();
    await reset.click();
    await expect(reset).toBeChecked();

    // 沒按「確認設定」就關掉，再打開要回到「保留」
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(keep).toHaveCount(0);
    await page.getByTestId('lock-change-method').click();
    await expect(keep).toBeChecked();
    await expect(reset).not.toBeChecked();
  });

  test('confirming writes the reset choice into the form', async ({ page }) => {
    // 名單 100 是公開，開上鎖不會改 type，所以「完成」只看 resetReadPermissions
    const save = page.getByTestId('edit-mode-save');
    const confirmAndLeave = async () => {
      await page.getByTestId('reset-unlock-confirm').click();
      await expect(page.getByTestId('lock-type-password')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('lock-type-password')).toHaveCount(0);
    };

    await gotoPasswordConfig(page, '100');
    await page.getByTestId('lock-change-method').click();
    await confirmAndLeave();
    await expect(save).toBeDisabled();

    await openPasswordConfig(page);
    await page.getByTestId('lock-change-method').click();
    await page.locator('[role="radio"][value="true"]').click();
    await confirmAndLeave();
    await expect(save).toBeEnabled();
  });
});

import { expect, Page, test } from '@playwright/test';
import { anonymousStorageState, buildStorageState } from '../fixtures/auth';
import { FAKE_TOKEN, TEST_USER_A } from '../fixtures/users';
import { MOCK_LIST_PASSWORD } from '../mock-server/state';

// 上鎖名單（mock 的 103，userb 的密碼名單）的提示與登入流程。
const LOCKED_LIST_URL = '/userb/list/103';

// 不碰真的 Google：把 Google 登入 script 換成一顆按了就回 credential 的假按鈕，
// 並攔截 POST /auth/google，決定 isNewUser
const stubGoogleLogin = async (page: Page, isNewUser: boolean) => {
  await page.route('https://accounts.google.com/gsi/client', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
        let callback;
        window.google = { accounts: { id: {
          initialize: (config) => { callback = config.callback; },
          renderButton: (element) => {
            const button = document.createElement('button');
            button.dataset.testid = 'google-login-stub';
            button.textContent = 'stub';
            button.onclick = () => callback({ credential: 'stub-credential' });
            element.replaceChildren(button);
          },
        } } };`,
    })
  );
  await page.route('**/auth/google', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    await route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      json: {
        code: '200',
        message: 'Successfully logged in',
        content: { isNewUser, accessToken: FAKE_TOKEN, user: TEST_USER_A },
      },
    });
  });
};

// 未登入在上鎖名單按解鎖，登入
const loginFromLockedList = async (page: Page, isNewUser: boolean) => {
  await stubGoogleLogin(page, isNewUser);
  await page.goto(LOCKED_LIST_URL);
  await page.getByTestId('locked-hint-unlock').click();
  await page.getByTestId('google-login-stub').click();
};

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

  // L7：新用戶登入後先完成個人檔案，儲存後回到名單並開解鎖頁
  test('L7 new user completes the profile before unlocking', async ({
    page,
  }) => {
    await page.route('**/users/me', async (route) => {
      if (route.request().method() !== 'PUT') return route.fallback();
      await route.fulfill({
        headers: { 'Access-Control-Allow-Origin': '*' },
        json: {
          code: '200',
          message: 'success',
          content: {
            ...(route.request().postDataJSON() as object),
            accessToken: FAKE_TOKEN,
          },
        },
      });
    });
    await loginFromLockedList(page, true);

    await expect(page).toHaveURL('/user/edit');
    const startEdit = page.getByRole('button', { name: '立即編輯' });
    await expect(startEdit).toBeVisible();
    await startEdit.click();
    await expect(startEdit).toBeHidden();

    await page.getByText('姓名', { exact: true }).click();
    await page.getByRole('textbox').fill('New Name');
    await page.getByRole('button', { name: '完成' }).click();
    await page.getByRole('button', { name: '儲存' }).click();

    await expect(page).toHaveURL(LOCKED_LIST_URL);
    await expect(page.getByTestId('unlock-list-page')).toBeVisible();

    // 關掉後照一般流程顯示提示，不會再開解鎖頁或要求完成個人檔案
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('unlock-list-page')).toBeHidden();
    await expect(page.getByTestId('locked-hint-unlock')).toBeVisible();
  });

  // L8：舊用戶登入後留在名單，直接開解鎖頁
  test('L8 existing user goes straight to the unlock page', async ({
    page,
  }) => {
    await loginFromLockedList(page, false);
    await expect(page.getByTestId('unlock-list-page')).toBeVisible();
    await expect(page).toHaveURL(LOCKED_LIST_URL);
  });

  // L9：新用戶沒儲存就用上一頁離開編輯頁：回到名單顯示上鎖提示，可以再按解鎖
  test('L9 leaving the profile with browser back shows the locked hint', async ({
    page,
  }) => {
    await loginFromLockedList(page, true);
    await expect(page.getByRole('button', { name: '立即編輯' })).toBeVisible();
    await page.goBack();

    await expect(page).toHaveURL(LOCKED_LIST_URL);
    const unlockButton = page.getByTestId('locked-hint-unlock');
    await expect(unlockButton).toBeVisible();
    await unlockButton.click();
    await expect(page.getByTestId('unlock-list-page')).toBeVisible();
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

  // L4：密碼錯誤時留在解鎖頁並提示；密碼正確後關掉解鎖頁、提示消失、顯示按讚列
  test('L4 unlocks the list with the password', async ({ page }) => {
    await page.goto(LOCKED_LIST_URL);
    // mock 的名額剩 2 名，顯示即將額滿
    await expect(page.getByTestId('locked-hint-capacity')).toBeVisible();
    await page.getByTestId('locked-hint-unlock').click();

    const unlockPage = page.getByTestId('unlock-list-page');
    const input = page.getByTestId('unlock-input');
    const submit = page.getByTestId('unlock-submit');
    await expect(submit).toBeDisabled();

    await input.fill('wrong-password');
    await submit.click();
    // 密碼錯誤用 ErrorDrawer 提示，不彈 toast；關掉後回到解鎖頁，可以再輸入
    const errorTitle = page.getByTestId('error-drawer');
    await expect(errorTitle).toHaveText('密碼輸入錯誤！');
    await expect(
      page.getByText('此份上鎖名單必須輸入正確的密碼才能完整開啟。')
    ).toBeVisible();
    await expect(page.getByTestId('toast-title')).toHaveCount(0);
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(errorTitle).toBeHidden();
    await expect(unlockPage).toBeVisible();

    await input.click();
    await input.fill(MOCK_LIST_PASSWORD);
    await submit.click();
    await expect(unlockPage).toBeHidden();
    await expect(page.getByTestId('locked-hint-unlock')).toBeHidden();
    await expect(page.getByTestId('like-button')).toBeVisible();
  });

  // L6：送出時名額剛好滿了（BE 409 CAPACITY_FULL），用 ErrorDrawer 提示，留在解鎖頁
  test('L6 shows the error drawer when the capacity is full', async ({
    page,
  }) => {
    await page.route('**/lists/103/unlock', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      await route.fulfill({
        status: 409,
        headers: { 'Access-Control-Allow-Origin': '*' },
        json: { error: { code: 'CAPACITY_FULL', message: 'CAPACITY_FULL' } },
      });
    });
    await page.goto(LOCKED_LIST_URL);
    await page.getByTestId('locked-hint-unlock').click();
    await page.getByTestId('unlock-input').fill(MOCK_LIST_PASSWORD);
    await page.getByTestId('unlock-submit').click();

    const errorTitle = page.getByTestId('error-drawer');
    await expect(errorTitle).toHaveText('動作慢了！解鎖名額已全滿了！');
    // 內文分兩行
    await expect(page.getByText('這份名單太搶手了')).toHaveText(
      '這份名單太搶手了，暫時無法解鎖。\n敲敲創作人請他加開名額，晚點再回來看看吧。',
      { useInnerText: true }
    );
    await expect(page.getByTestId('toast-title')).toHaveCount(0);

    await page.getByRole('button', { name: 'Close' }).click();
    await expect(errorTitle).toBeHidden();
    await expect(page.getByTestId('unlock-list-page')).toBeVisible();
  });

  // L5：擁有者看自己的上鎖名單，上鎖提示從頭到尾都不出現。
  // SSR 是匿名資料（canViewContent: false），hydrate 前要清掉 access，否則提示會閃一下（AGENTS.md §13.1）
  test('L5 owner never sees the locked hint on their own locked list', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __lockedHintSeen: boolean };
      w.__lockedHintSeen = false;
      new MutationObserver(() => {
        if (document.querySelector('[data-testid="locked-hint-unlock"]')) {
          w.__lockedHintSeen = true;
        }
      }).observe(document, { childList: true, subtree: true });
    });

    await page.goto('/usera/list/104');
    await expect(page.getByTestId('like-button')).toBeVisible();
    await page.waitForLoadState('networkidle');
    const seen = await page.evaluate(
      () =>
        (window as unknown as { __lockedHintSeen: boolean }).__lockedHintSeen
    );
    expect(seen).toBe(false);
  });
});

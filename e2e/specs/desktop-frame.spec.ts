import { devices, expect, Page, test } from '@playwright/test';
import { anonymousStorageState, buildStorageState } from '../fixtures/auth';

// 桌機 UA：所有頁面顯示在 430px 白框內，捲動發生在框內
const DESKTOP = {
  userAgent: devices['Desktop Chrome'].userAgent,
  isMobile: false,
  viewport: { width: 1280, height: 800 },
};
const FRAME_WIDTH = 430;
const TOTAL_IDEAS = 41; // e2e/mock-server/state.ts list "100"

// 430 - 144（按鈕左右留白）
const GOOGLE_BUTTON_WIDTH = '286';

// 以假的 Google script 記下傳給登入按鈕的寬度
const stubGoogleButton = (page: Page) =>
  page.route('https://accounts.google.com/gsi/client', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `window.google = { accounts: { id: {
        initialize() {},
        cancel() {},
        renderButton(el, options) { el.dataset.gsiWidth = options.width; },
      } } };`,
    })
  );

const frameOf = (page: Page) => page.getByTestId('desktop-frame');
const scrollerOf = (page: Page) => page.getByTestId('desktop-scroll');

const expectNotScrollable = async (page: Page) => {
  const overflow = () =>
    scrollerOf(page).evaluate((el) => ({
      frame: el.scrollHeight - el.clientHeight,
      window:
        document.documentElement.scrollHeight -
        document.documentElement.clientHeight,
    }));
  await expect.poll(overflow).toEqual({ frame: 0, window: 0 });
};

test.beforeEach(async ({ request }) => {
  await request.post('http://localhost:4000/__test__/reset');
});

test.describe('desktop frame', () => {
  test.use({ ...DESKTOP, storageState: anonymousStorageState });

  for (const path of [
    '/discovery',
    '/official',
    '/usera',
    '/usera/list/100',
    '/settings',
  ]) {
    test(`${path} is inside the frame`, async ({ page }) => {
      await stubGoogleButton(page);
      await page.goto(path);
      const frame = frameOf(page);
      await expect(frame).toBeVisible();
      await expect(scrollerOf(page)).not.toBeEmpty();
      await page.waitForLoadState('networkidle');

      const box = (await frame.boundingBox())!;
      expect(box.width).toBe(FRAME_WIDTH);
      expect(box.x).toBe((DESKTOP.viewport.width - FRAME_WIDTH) / 2);

      const prompt = page.getByAltText('Device Phone Mobile');
      const terms = page.locator('a[href*="terms"i]').last();
      await expect(prompt).toBeVisible();
      await expect(terms).toBeVisible();
      const promptBox = (await prompt.boundingBox())!;
      const termsBox = (await terms.boundingBox())!;
      expect(promptBox.y + promptBox.height).toBeLessThanOrEqual(box.y);
      expect(termsBox.y).toBeGreaterThanOrEqual(box.y + box.height);
      expect(termsBox.y + termsBox.height).toBeLessThanOrEqual(
        DESKTOP.viewport.height
      );

      // 內容沒有超出框的左右兩側
      const scroller = await scrollerOf(page).evaluate((el) => ({
        overflowX: el.scrollWidth - el.clientWidth,
      }));
      expect(scroller.overflowX).toBeLessThanOrEqual(0);

      if (path === '/discovery') {
        await expect(page.locator('[data-gsi-width]')).toHaveAttribute(
          'data-gsi-width',
          GOOGLE_BUTTON_WIDTH
        );
      }
    });
  }

  test('login drawer button is sized to the frame', async ({ page }) => {
    await stubGoogleButton(page);
    await page.goto('/usera');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByTestId('login-drawer-title')).toBeVisible();
    await expect(page.locator('[data-gsi-width]')).toHaveAttribute(
      'data-gsi-width',
      GOOGLE_BUTTON_WIDTH
    );
  });

  test('header and floating buttons stay while the frame scrolls', async ({
    page,
  }) => {
    for (const path of ['/discovery', '/usera/list/100']) {
      await page.goto(path);
      const header = scrollerOf(page)
        .locator('#relist-header, .sticky')
        .first();
      const addButton = page.locator('#floating-button-footer > button');
      await expect(header).toBeVisible();
      await expect(addButton).toBeVisible();
      if (path === '/usera/list/100') {
        await expect(page.getByTestId('idea-row').first()).toBeVisible();
      }
      const headerBefore = await header.boundingBox();
      const addBefore = await addButton.boundingBox();

      await expect
        .poll(() =>
          scrollerOf(page).evaluate((el) => {
            el.scrollTop = 300;
            return el.scrollTop;
          })
        )
        .toBeGreaterThan(0);
      expect(await header.boundingBox()).toEqual(headerBefore);
      expect(await addButton.boundingBox()).toEqual(addBefore);
    }
  });

  test('scrolling to the bottom loads every idea', async ({ page }) => {
    await page.goto('/usera/list/100');
    const rows = page.getByTestId('idea-row');
    await expect(rows.first()).toBeVisible();

    await expect
      .poll(
        async () => {
          await scrollerOf(page).evaluate((el) => {
            el.scrollTop = el.scrollHeight;
          });
          return rows.count();
        },
        { timeout: 15_000 }
      )
      .toBe(TOTAL_IDEAS);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
});

// 網點背景要跟著內容高度，捲到底時仍蓋滿白框
test.describe('tile background covers the scrolled content', () => {
  test.use({
    ...DESKTOP,
    viewport: { width: 1280, height: 500 },
    storageState: anonymousStorageState,
  });

  for (const path of ['/usera', '/userb/list/102', '/usera/list/100']) {
    test(path, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const sizes = () =>
        scrollerOf(page).evaluate((el) => ({
          isScrollable: el.scrollHeight > el.clientHeight,
          uncovered:
            el.scrollHeight -
            (el.querySelector('.bg-user-page-grid')?.clientHeight ?? 0),
        }));
      await expect.poll(sizes).toEqual({ isScrollable: true, uncovered: 0 });
    });
  }
});

test.describe('desktop short pages do not scroll', () => {
  test.use({ ...DESKTOP, storageState: buildStorageState() });

  const SHORT_PAGES = [
    { path: '/userb/list/102', ready: 'Idea 2' },
    { path: '/usera/list/101/reorder', ready: 'Idea 3' },
    { path: '/error' },
    { path: '/usera/list/999' },
    { path: '/no/such/page' },
    { path: '/idea/create' },
  ];

  for (const { path, ready } of SHORT_PAGES) {
    test(`${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await expect(frameOf(page)).toBeVisible();
      if (ready) {
        await expect(page.getByText(ready, { exact: true })).toBeVisible();
      }
      await expectNotScrollable(page);
    });
  }
});

test.describe('desktop window narrower than 640px', () => {
  test.use({
    ...DESKTOP,
    viewport: { width: 500, height: 800 },
    storageState: anonymousStorageState,
  });

  test('content fills the window without a border', async ({ page }) => {
    await page.goto('/usera/list/100');
    const frame = frameOf(page);
    await expect(frame).toBeVisible();
    expect(await frame.boundingBox()).toEqual({
      x: 0,
      y: 0,
      width: 500,
      height: 800,
    });
    await expect(frame).toHaveCSS('border-top-width', '0px');
    await expect(page.getByAltText('Device Phone Mobile')).toBeHidden();
  });
});

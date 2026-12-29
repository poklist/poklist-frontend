import { devices, expect, Page, test } from '@playwright/test';
import { anonymousStorageState } from '../fixtures/auth';

// 桌機 UA：捲動發生在白框內的 desktop-scroll；手機 UA（project 預設）捲動 window
const DESKTOP = {
  userAgent: devices['Desktop Chrome'].userAgent,
  isMobile: false,
  viewport: { width: 1280, height: 800 },
};
const TOTAL_LISTS = 30;
const TOTAL_IDEAS = 41; // e2e/mock-server/state.ts list "100"

// mock 的 usera 名單太少，捲動位置會被內容高度限制。標題要長，第一頁就能捲超過 400px
const USER_LISTS = Array.from({ length: TOTAL_LISTS }, (_, i) => ({
  id: i === 0 ? '100' : `scroll-${i}`,
  title: `List ${i + 1} ${'with a long title '.repeat(5)}`,
  description: '',
  coverImage: '',
  externalLink: '',
  categoryID: 1,
  type: 1,
  lock: { method: 'none' },
}));

const stubUserLists = (page: Page) =>
  page.route(
    (url) => url.port === '4000' && url.pathname === '/usera/lists',
    (route) => {
      const params = new URL(route.request().url()).searchParams;
      const offset = Number(params.get('offset') ?? 0);
      const limit = Number(params.get('limit') ?? 10);
      return route.fulfill({
        headers: { 'Access-Control-Allow-Origin': '*' },
        json: {
          code: '0000',
          message: 'success',
          content: USER_LISTS.slice(offset, offset + limit),
          offset,
          limit,
          totalElements: USER_LISTS.length,
        },
      });
    }
  );

const scrollerOf = (page: Page) => page.getByTestId('desktop-scroll');
const scrollTopOf = (page: Page) =>
  scrollerOf(page).evaluate((el) => el.scrollTop);

// scroll 事件要到下一個畫格才送出。等它送出再返回，否則緊接著的換頁會比
// 位置記錄還早（真人捲動後不可能在同一個畫格換頁）
const scrollFrameTo = async (page: Page, top: number) => {
  await scrollerOf(page).evaluate(async (el, value) => {
    el.scrollTop = value;
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    );
  }, top);
  return scrollTopOf(page);
};

const loadAll = (page: Page, testId: string, total: number) =>
  expect
    .poll(async () => {
      await scrollerOf(page).evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      return page.getByTestId(testId).count();
    })
    .toBe(total);

const expectUserPage = async (page: Page) => {
  await expect(page).toHaveURL('/usera');
  await expect(page.getByTestId('list-row').first()).toBeVisible();
};

const expectListPage = async (page: Page) => {
  await expect(page).toHaveURL('/usera/list/100');
  await expect(page.getByTestId('idea-row').first()).toBeVisible();
};

// 用 dispatchEvent 而不是 click()：click() 會先把元素捲進畫面，
// 改掉離開頁面前的捲動位置
const clickAuthor = (page: Page) =>
  page.locator('#header-middle').getByText('User A').dispatchEvent('click');

const clickList = (page: Page) =>
  page.locator('[data-list-id="100"]').dispatchEvent('click');

const expectRestored = (page: Page, expected: number) =>
  expect
    .poll(async () => Math.abs((await scrollTopOf(page)) - expected))
    .toBeLessThanOrEqual(5);

test.beforeEach(async ({ page, request }) => {
  await request.post('http://localhost:4000/__test__/reset');
  await stubUserLists(page);
});

test.describe('desktop scroll position', () => {
  test.use({ ...DESKTOP, storageState: anonymousStorageState });

  test('a new page starts at the top', async ({ page }) => {
    await page.goto('/usera/list/100');
    await expectListPage(page);
    expect(await scrollFrameTo(page, 400)).toBe(400);

    await clickAuthor(page);
    await expectUserPage(page);
    const scrollable = await scrollerOf(page).evaluate(
      (el) => el.scrollHeight - el.clientHeight
    );
    expect(scrollable).toBeGreaterThan(400);
    expect(await scrollTopOf(page)).toBe(0);
  });

  test('back restores the position, then a new visit starts at the top', async ({
    page,
  }) => {
    await page.goto('/usera');
    await expectUserPage(page);
    await loadAll(page, 'list-row', TOTAL_LISTS);
    const left = await scrollFrameTo(page, 1200);
    expect(left).toBeGreaterThan(400);

    await clickList(page);
    await expectListPage(page);
    await page.goBack();
    await expectUserPage(page);
    await expectRestored(page, left);

    await clickList(page);
    await expectListPage(page);
    expect(await scrollTopOf(page)).toBe(0);
  });

  test('back restores the bottom of a fully loaded list', async ({ page }) => {
    await page.goto('/usera/list/100');
    await expectListPage(page);
    await loadAll(page, 'idea-row', TOTAL_IDEAS);
    const left = await scrollFrameTo(page, 100_000);
    expect(left).toBeGreaterThan(400);

    await clickAuthor(page);
    await expectUserPage(page);
    await page.goBack();
    await expectListPage(page);
    await expectRestored(page, left);
  });

  test('forward restores the position', async ({ page }) => {
    await page.goto('/usera/list/100');
    await expectListPage(page);
    const listTop = await scrollFrameTo(page, 400);

    await clickAuthor(page);
    await expectUserPage(page);
    const userTop = await scrollFrameTo(page, 600);
    expect(userTop).toBeGreaterThan(400);

    await page.goBack();
    await expectListPage(page);
    await expectRestored(page, listTop);

    await page.goForward();
    await expectUserPage(page);
    await expectRestored(page, userTop);
  });
});

test.describe('mobile window scroll', () => {
  test.use({ storageState: anonymousStorageState });

  test('a new page starts at the top and back restores the position', async ({
    page,
  }) => {
    const scrollY = () => page.evaluate(() => window.scrollY);
    await page.goto('/usera/list/100');
    await expectListPage(page);
    await page.evaluate(() => window.scrollTo(0, 400));
    expect(await scrollY()).toBe(400);

    await clickAuthor(page);
    await expectUserPage(page);
    await expect.poll(scrollY).toBe(0);

    await page.goBack();
    await expectListPage(page);
    await expect
      .poll(async () => Math.abs((await scrollY()) - 400))
      .toBeLessThanOrEqual(5);
  });
});

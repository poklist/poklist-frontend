import { devices, expect, Page, test } from '@playwright/test';
import { anonymousStorageState, buildStorageState } from '../fixtures/auth';

// 浮動按鈕固定在底部：左側按鈕靠左下、「+」靠右下。
// 手機 UA 相對視窗，桌機 UA 相對白框。
const DESKTOP_DEVICE = {
  userAgent: devices['Desktop Chrome'].userAgent,
  isMobile: false,
};
const BOTTOM_GAP = 8;
const SIDE_GAP = 26;
const TOLERANCE = 5;

const expectGap = (actual: number, expected: number, label: string) => {
  expect(
    Math.abs(actual - expected),
    `${label}: ${actual}px, expected ${expected}px`
  ).toBeLessThanOrEqual(TOLERANCE);
};

const expectButtonsAtCorners = async (
  page: Page,
  { hasAddButton }: { hasAddButton: boolean }
) => {
  const leftButtons = page.locator('#floating-button-footer > div > button');
  const addButton = page.locator('#floating-button-footer > button');
  await expect(leftButtons.first()).toBeVisible();
  await expect(addButton).toHaveCount(hasAddButton ? 1 : 0);

  // 有白框（桌機）時比較白框；否則比較視窗。clientWidth／clientHeight 不含捲軸
  const frame = page.getByTestId('desktop-frame');
  const area = (await frame.count())
    ? (await frame.boundingBox())!
    : await page.evaluate(() => ({
        x: 0,
        y: 0,
        width: document.documentElement.clientWidth,
        height: document.documentElement.clientHeight,
      }));
  const bottom = area.y + area.height;
  const right = area.x + area.width;

  const left = (await leftButtons.first().boundingBox())!;
  expectGap(left.x - area.x, SIDE_GAP, 'left button left gap');
  expectGap(
    bottom - (left.y + left.height),
    BOTTOM_GAP,
    'left button bottom gap'
  );

  if (!hasAddButton) return;
  const add = (await addButton.boundingBox())!;
  expectGap(right - (add.x + add.width), SIDE_GAP, '"+" right gap');
  expectGap(bottom - (add.y + add.height), BOTTOM_GAP, '"+" bottom gap');
};

const PAGES = [
  { path: '/discovery', hasAddButton: true },
  { path: '/official', hasAddButton: false },
  { path: '/usera', hasAddButton: true },
  { path: '/usera/list/100', hasAddButton: true },
];

const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 768, height: 800 },
  { width: 640, height: 800 },
  // 手機寬度：修改前後位置相同
  { width: 390, height: 844 },
];

test.beforeEach(async ({ request }) => {
  await request.post('http://localhost:4000/__test__/reset');
});

for (const viewport of VIEWPORTS) {
  test.describe(`viewport ${viewport.width}x${viewport.height}`, () => {
    test.use({
      viewport,
      storageState: anonymousStorageState,
      // 桌機寬度改用桌機 UA
      ...(viewport.width >= 640 && DESKTOP_DEVICE),
    });

    for (const { path, hasAddButton } of PAGES) {
      test(`floating buttons sit at the corners on ${path}`, async ({
        page,
      }) => {
        await page.goto(path);
        await expect(page.getByTestId('desktop-frame')).toHaveCount(
          viewport.width >= 640 ? 1 : 0
        );
        await expectButtonsAtCorners(page, { hasAddButton });
      });
    }
  });
}

const SHORT_VIEWPORTS = [
  { width: 390, height: 500 },
  { width: 1280, height: 500, ...DESKTOP_DEVICE },
];

const LAST_ROWS = [
  { path: '/usera', rowTestId: 'list-row' },
  { path: '/userb/list/102', rowTestId: 'idea-row' },
];

for (const { width, height, ...device } of SHORT_VIEWPORTS) {
  test.describe(`short viewport ${width}x${height}`, () => {
    test.use({
      viewport: { width, height },
      storageState: anonymousStorageState,
      ...device,
    });

    for (const { path, rowTestId } of LAST_ROWS) {
      test(`last row is not covered by "+" on ${path}`, async ({ page }) => {
        await page.goto(path);
        const lastRow = page.getByTestId(rowTestId).last();
        const addButton = page.locator('#floating-button-footer > button');
        await expect(lastRow).toBeVisible();
        await expect(addButton).toBeVisible();

        if (width >= 640) {
          await page.getByTestId('desktop-scroll').evaluate((el) => {
            el.scrollTop = el.scrollHeight;
          });
        } else {
          await page.evaluate(() =>
            window.scrollTo(0, document.documentElement.scrollHeight)
          );
        }

        const row = (await lastRow.boundingBox())!;
        const add = (await addButton.boundingBox())!;
        const rowBottom = row.y + row.height;
        expect(
          rowBottom,
          `last row bottom ${rowBottom}px, "+" top ${add.y}px`
        ).toBeLessThanOrEqual(add.y);
      });
    }
  });
}

test.describe('desktop list page states', () => {
  test.use({
    viewport: { width: 1280, height: 800 },
    ...DESKTOP_DEVICE,
    storageState: buildStorageState(),
  });

  test('owner with a liked list has no "+"', async ({ page }) => {
    await page.goto('/usera/list/100');
    await expect(page.getByTestId('like-button')).toHaveAttribute(
      'data-liked',
      'true'
    );
    await expectButtonsAtCorners(page, { hasAddButton: false });
  });

  test('reader keeps the position before and after liking', async ({
    page,
  }) => {
    await page.goto('/userb/list/102');
    const likeButton = page.getByTestId('like-button');
    await expect(likeButton).toHaveAttribute('data-liked', 'false');
    await expectButtonsAtCorners(page, { hasAddButton: true });

    await likeButton.click();
    await expect(likeButton).toHaveAttribute('data-liked', 'true');
    await expectButtonsAtCorners(page, { hasAddButton: true });
  });
});

test.describe('desktop scrolling', () => {
  test.use({
    viewport: { width: 1280, height: 800 },
    ...DESKTOP_DEVICE,
    storageState: anonymousStorageState,
  });

  test('short content keeps the buttons at the bottom', async ({ page }) => {
    await page.goto('/userb/list/102');
    await expect(page.getByText('Idea 2', { exact: true })).toBeVisible();
    const isScrollable = await page
      .getByTestId('desktop-scroll')
      .evaluate((el) => el.scrollHeight > el.clientHeight);
    expect(isScrollable).toBe(false);
    await expectButtonsAtCorners(page, { hasAddButton: true });
  });

  test('long page keeps the buttons while scrolling', async ({ page }) => {
    await page.goto('/usera/list/100');
    await expect(page.getByText('Idea 3', { exact: true })).toBeVisible();
    await expectButtonsAtCorners(page, { hasAddButton: true });

    const scrollTop = await page
      .getByTestId('desktop-scroll')
      .evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        return el.scrollTop;
      });
    expect(scrollTop).toBeGreaterThan(0);
    await expectButtonsAtCorners(page, { hasAddButton: true });
  });
});

test.describe('locked list without access', () => {
  test.use({
    viewport: { width: 1280, height: 800 },
    ...DESKTOP_DEVICE,
    storageState: anonymousStorageState,
  });

  test('does not show the floating buttons', async ({ page }) => {
    await page.goto('/userb/list/103');
    await expect(page.getByTestId('locked-hint-unlock')).toBeVisible();
    await expect(page.locator('#floating-button-footer')).toHaveCount(0);
  });
});

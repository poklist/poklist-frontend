import { expect, Page, test } from '@playwright/test';
import path from 'path';
import { buildStorageState } from '../fixtures/auth';

const AVATAR_FILE = path.join(
  process.cwd(),
  'public/favicon/favicon-512x512.png'
);

test.use({ storageState: buildStorageState() });

test.beforeEach(async ({ page, request }) => {
  await request.post('http://localhost:4000/__test__/reset');
  await page.goto('/user/edit');
});

const editorOf = (page: Page) => page.getByRole('dialog');

const openAvatarEditor = (page: Page) =>
  page.locator('#profile-image label').click();

test.describe('profile field editor', () => {
  test('text saved in one field does not leak into the next field', async ({
    page,
  }) => {
    const editor = editorOf(page);
    await page.getByText('個人自介', { exact: true }).click();
    await editor.getByRole('textbox').fill('hello bio');
    await editor.getByRole('button', { name: '完成' }).click();
    await expect(editor).toHaveCount(0);
    await expect(page.getByText('hello bio')).toBeVisible();

    await page.getByText('your.link', { exact: true }).click();
    await expect(editor.getByRole('textbox')).toHaveValue('');
    await expect(editor.getByRole('button', { name: '完成' })).toBeDisabled();
  });

  test('cancelled text is discarded when the field is reopened', async ({
    page,
  }) => {
    const editor = editorOf(page);
    await page.getByText('個人自介', { exact: true }).click();
    await editor.getByRole('textbox').fill('not saved');
    await page.keyboard.press('Escape');
    await expect(editor).toHaveCount(0);

    await page.getByText('個人自介', { exact: true }).click();
    await expect(editor.getByRole('textbox')).toHaveValue('');
  });

  test('bio can be cleared', async ({ page }) => {
    const editor = editorOf(page);
    await page.getByText('個人自介', { exact: true }).click();
    await editor.getByRole('textbox').fill('hello bio');
    await editor.getByRole('button', { name: '完成' }).click();
    await expect(editor).toHaveCount(0);

    await page.getByText('個人自介', { exact: true }).click();
    await expect(editor.getByRole('textbox')).toHaveValue('hello bio');
    await editor.getByRole('textbox').fill('');
    await editor.getByRole('button', { name: '完成' }).click();
    await expect(editor).toHaveCount(0);
    await expect(page.getByText('hello bio')).toHaveCount(0);
    await expect(page.getByText('輸入你的個人自介')).toBeVisible();
  });

  test('avatar editor offers image selection after a text edit', async ({
    page,
  }) => {
    const editor = editorOf(page);
    await page.getByText('個人自介', { exact: true }).click();
    await editor.getByRole('textbox').fill('hello bio');
    await editor.getByRole('button', { name: '完成' }).click();
    await expect(editor).toHaveCount(0);

    await openAvatarEditor(page);
    await expect(editor.getByText('選擇圖片')).toBeVisible();
  });

  test('avatar can be replaced again after it was saved once', async ({
    page,
  }) => {
    const editor = editorOf(page);
    await openAvatarEditor(page);
    await editor.locator('input[type="file"]').setInputFiles(AVATAR_FILE);
    await expect(editor.getByTestId('cropper')).toBeVisible();
    await editor.getByTestId('edit-mode-save').click();
    await expect(editor).toHaveCount(0);

    await openAvatarEditor(page);
    await expect(editor.getByText('選擇圖片')).toBeVisible();
  });
});

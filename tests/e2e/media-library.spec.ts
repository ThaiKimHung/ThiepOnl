import { test, expect } from '@playwright/test';
import { demoWedding } from '../../src/lib/defaults';

test('selects a personal image for the cover and crops it into a new upload', async ({ page }) => {
  const wedding = demoWedding(); wedding.slug = 'media-test';
  await page.route('**/api/auth', r => r.fulfill({ json: { required: false, ok: true } }));
  await page.route('**/api/weddings/media-test', r => r.request().method() === 'PATCH' ? r.fulfill({ json: wedding }) : r.fulfill({ json: wedding }));
  await page.route('**/api/media', r => r.fulfill({ json: [{ url: '/fixture.png', name: 'personal.png', type: 'image', bytes: 100, modifiedAt: '' }] }));
  await page.route('**/fixture.png', r => r.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aX8AAAAASUVORK5CYII=', 'base64') }));
  let uploaded = false;
  await page.route('**/api/upload**', r => { uploaded = true; return r.fulfill({ json: { url: '/uploads/cropped.png' } }); });
  await page.goto('/soan/media-test');
  await page.getByRole('button', { name: /Ảnh & nhạc/ }).click();
  await page.getByRole('button', { name: 'Thư viện media' }).click();
  await page.getByLabel('Nguồn media').selectOption('personal');
  await page.getByLabel('Tìm media').fill('personal');
  await page.getByRole('button', { name: 'Dùng làm ảnh bìa' }).click();
  await page.getByRole('button', { name: 'Cắt ảnh bìa', exact: true }).click();
  await page.getByLabel('Tỷ lệ cắt').selectOption('1');
  await page.getByRole('button', { name: 'Lưu ảnh đã cắt' }).click();
  await expect.poll(() => uploaded).toBe(true);
  await expect(page.locator('.img-field img').first()).toHaveAttribute('src', '/uploads/cropped.png');
});

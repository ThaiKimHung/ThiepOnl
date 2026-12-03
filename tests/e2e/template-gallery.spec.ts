import { test, expect } from '@playwright/test';

test('accent insensitive search persists while filtering', async ({ page }) => {
  await page.goto('/mau');
  await page.getByLabel('Tìm mẫu').fill('hong phan');
  await expect(page.getByRole('heading', { name: 'Hồng Phấn' })).toBeVisible();
  await page.getByLabel('Tông nền').selectOption('light');
  await expect(page.getByLabel('Tìm mẫu')).toHaveValue('hong phan');
  await expect(page.getByRole('heading', { name: 'Hồng Phấn' })).toBeVisible();
});

test('pilot templates expose distinct live cover structures', async ({ page }) => {
  await page.goto('/mau/invio/moc-thu');
  await expect(page.locator('[data-reference-template="moc-thu"] [class*=style_cover__]')).toBeVisible();
  await page.goto('/mau/invio/huong-cang');
  await expect(page.locator('[data-reference-template="huong-cang"] [class*=style_cover__]')).toBeVisible();
  await page.goto('/mau/invio/tinh-khoi');
  await expect(page.locator('[data-reference-template="tinh-khoi"] [class*=style_cover__]')).toBeVisible();
});

test('all reference templates can be previewed with a personal-data renderer', async ({ page }) => {
  for (const id of ['hong-phan', 'sen-hong', 'tap-chi', 'dem-sao']) {
    await page.goto(`/mau/invio/${id}`);
    await expect(page.locator(`[data-reference-template="${id}"]`)).toBeVisible();
    await expect(page.getByText('Mẫu này chưa có bản dựng thiệp')).toHaveCount(0);
  }
});

test('all 41 reference covers render without runtime errors or remote asset calls', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/mau');
  const paths = await page.locator('a[href^="/mau/invio/"]').evaluateAll(links => links.map(a => a.getAttribute('href')!));
  expect(paths).toHaveLength(41);
  const errors: string[] = [];
  const remote: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (/invio\.click/.test(request.url())) remote.push(request.url()); });
  for (const path of paths) {
    await page.goto(path);
    await expect(page.locator(`[data-reference-template="${path.split('/').pop()}"]`)).toBeVisible();
  }
  expect(errors).toEqual([]);
  expect(remote).toEqual([]);
});

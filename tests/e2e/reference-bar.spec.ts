import { test, expect } from '@playwright/test';

test('ngoc-trai interaction bar appears after opening and opens RSVP', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/mau/invio/ngoc-trai?fullscreen=1');
  const bar = page.locator('.ib-bar');
  await expect(page.locator('.ib')).toHaveAttribute('inert', '');
  await page.locator('[data-reference-gate]').click({ force: true });
  await expect(page.locator('.ib')).toHaveClass(/is-on/, { timeout: 8000 });
  await expect(page.locator('.ib')).toHaveClass(/is-on/, { timeout: 8000 });
  await expect(bar).toBeVisible();
  await bar.getByRole('button', { name: 'RSVP' }).click();
  await expect(page.getByRole('dialog').locator('.lx-sheet-in')).toBeVisible();
});

test('preview wishes do not post and hearts persist', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/mau/invio/ngoc-trai?fullscreen=1');
  await page.locator('[data-reference-gate]').click({ force: true });
  const bar = page.locator('.ib-bar');
  await expect(page.locator('.ib')).toHaveClass(/is-on/, { timeout: 8000 });
  await expect(bar).toBeVisible();
  let posts = 0;
  page.on('request', request => { if (request.method() === 'POST' && /wish/i.test(request.url())) posts++; });
  await bar.getByLabel('Viết lời chúc gửi cô dâu chú rể').fill('Chúc hạnh phúc');
  await bar.getByRole('button', { name: 'Gửi lời chúc' }).click();
  await expect(page.locator('.ib-toast')).toContainText('Bản xem thử');
  expect(posts).toBe(0);
  await bar.getByRole('button', { name: /Bắn tim/ }).click();
  await expect(bar.getByRole('button', { name: 'Bắn tim (đã bắn 1)' })).toBeVisible();
  await page.reload();
  await page.locator('[data-reference-gate]').click({ force: true });
  await expect(page.getByRole('button', { name: 'Bắn tim (đã bắn 1)' })).toBeVisible();
});

test('live bar respects disabled options and submits wishes', async ({ page, request }) => {
  const { demoWedding } = await import('../../src/lib/defaults');
  const w = demoWedding('invio:ngoc-trai');
  w.slug = `bar-${Date.now()}`;
  w.music.enabled = false;
  w.rsvp.enabled = false;
  w.sections.gift = false;
  expect((await request.post('/api/weddings', { data: w })).ok()).toBeTruthy();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/t/${w.slug}`);
  await page.locator('[data-reference-gate]').click({ force: true });
  const bar = page.locator('.ib-bar');
  await expect(page.locator('.ib')).toHaveClass(/is-on/, { timeout: 8000 });
  await expect(bar).toBeVisible();
  await expect(bar.getByRole('button', { name: 'RSVP' })).toHaveCount(0);
  await expect(bar.getByRole('button', { name: 'Mừng cưới qua mã QR' })).toHaveCount(0);
  await bar.getByLabel('Viết lời chúc gửi cô dâu chú rể').fill('Chúc hai bạn hạnh phúc');
  await bar.getByRole('button', { name: 'Gửi lời chúc' }).click();
  await bar.getByPlaceholder('Ví dụ: Minh Phạm').fill('Minh');
  const post = page.waitForResponse(response => response.request().method() === 'POST' && /wish/i.test(response.url()));
  await bar.getByRole('button', { name: 'Gửi', exact: true }).click();
  expect((await post).ok()).toBeTruthy();
  await expect(page.locator('.ib-toast')).toContainText(/đã được gửi|sẽ hiện sau/);
});

test('gift opens its sheet and failed wish submission preserves text', async ({ page, request }) => {
  const { demoWedding } = await import('../../src/lib/defaults');
  const w = demoWedding('invio:ngoc-trai');
  w.slug = `bar-failure-${Date.now()}`;
  w.music.enabled = false;
  w.sections.gift = true;
  w.gift.groom.accountNumber = '123456';
  expect((await request.post('/api/weddings', { data: w })).ok()).toBeTruthy();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/t/${w.slug}`);
  await page.locator('[data-reference-gate]').click({ force: true });
  const bar = page.locator('.ib-bar');
  await expect(page.locator('.ib')).toHaveClass(/is-on/, { timeout: 8000 });
  await bar.getByRole('button', { name: 'Mừng cưới qua mã QR' }).click();
  await expect(page.getByRole('dialog', { name: 'Mừng cưới' }).locator('.lx-sheet-in')).toBeVisible();
  await page.getByRole('button', { name: 'Đóng' }).click();
  await page.route('**/wishes', route => route.request().method() === 'POST' ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Không gửi được' }) }) : route.continue());
  const input = bar.getByLabel('Viết lời chúc gửi cô dâu chú rể');
  await input.fill('Chúc hạnh phúc');
  await bar.getByRole('button', { name: 'Gửi lời chúc' }).click();
  await bar.getByPlaceholder('Ví dụ: Minh Phạm').fill('Minh');
  await bar.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(page.locator('.ib-toast')).toContainText('Không gửi được');
  await expect(input).toHaveValue('Chúc hạnh phúc');
});

test('reduced-motion preview shows reference demo bubbles without heart animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/mau/invio/ngoc-trai?fullscreen=1');
  await page.locator('[data-reference-gate]').click({ force: true });
  const bubbles = page.locator('.ib-bubbles li');
  await expect(bubbles).toHaveCount(2);
  await expect(bubbles.first()).toContainText('Tú & Nhi');
  await page.getByRole('button', { name: /Bắn tim/ }).click();
  await expect(page.locator('.ib-burst i')).toHaveCount(0);
});

test('live wish cannot be submitted twice while the request is pending', async ({ page, request }) => {
  const { demoWedding } = await import('../../src/lib/defaults');
  const w = demoWedding('invio:ngoc-trai');
  w.slug = `bar-slow-${Date.now()}`;
  w.music.enabled = false;
  expect((await request.post('/api/weddings', { data: w })).ok()).toBeTruthy();
  await page.goto(`/t/${w.slug}`);
  await page.locator('[data-reference-gate]').click({ force: true });
  await expect(page.locator('.ib')).toHaveClass(/is-on/, { timeout: 8000 });
  const bar = page.locator('.ib-bar');
  await bar.getByLabel('Viết lời chúc gửi cô dâu chú rể').fill('Chúc hạnh phúc');
  await bar.getByRole('button', { name: 'Gửi lời chúc' }).click();
  await bar.getByPlaceholder('Ví dụ: Minh Phạm').fill('Minh');
  let posts = 0;
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/wishes', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    posts++;
    await pending;
    await route.continue();
  });
  await bar.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(bar.getByRole('button', { name: 'Gửi', exact: true })).toBeDisabled();
  await expect(bar.getByRole('button', { name: 'Gửi lời chúc' })).toBeDisabled();
  release();
  await expect(page.locator('.ib-toast')).toContainText(/đã được gửi|sẽ hiện sau/);
  expect(posts).toBe(1);
});

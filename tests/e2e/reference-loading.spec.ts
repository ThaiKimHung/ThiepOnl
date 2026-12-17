import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { demoWedding } from '../../src/lib/defaults';

// Trang khách chỉ tải mẫu đang dùng và chỉ tải ảnh album khi khách cuộn gần tới.
let seq = 0;
async function wedding(request: APIRequestContext, template: string, photos = 0) {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jGYoAAAAASUVORK5CYII=', 'base64');
  const urls: string[] = [];
  for (let i = 0; i < photos; i++) urls.push((await (await request.post('/api/upload', { headers: { 'content-type': 'image/png' }, data: png })).json()).url);
  const w = demoWedding(template);
  w.slug = `nap-${Math.random().toString(36).slice(2, 10)}-${seq++}`; // các worker chạy song song: thời gian có thể trùng
  w.music.enabled = false; w.cover = urls[0] || ''; w.gallery = urls.slice(1);
  expect((await request.post('/api/weddings', { data: w })).ok()).toBeTruthy();
  return w.slug;
}
const opened = (page: Page) => page.evaluate(() => document.querySelectorAll<HTMLElement>('[data-reference-gate], [data-opener]').forEach((el) => el.click()));

test('guest page downloads only the template of that invitation', async ({ page, request }) => {
  const slug = await wedding(request, 'invio:toi-gian');
  const files: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/assets/')) files.push(r.url().split('/').pop()!); });
  await page.goto(`/t/${slug}`);
  await expect(page.locator('[data-reference-template="toi-gian"]')).toBeVisible();
  expect(files.filter((f) => f.startsWith('toi-gian-')).map((f) => f.split('.').pop()).sort()).toEqual(['css', 'js']);
  expect(files.filter((f) => /^(huong-cang|vang-do|nhung-do)-/.test(f))).toEqual([]);
});

test('template that fails to download says so instead of staying blank', async ({ page, request }) => {
  const slug = await wedding(request, 'invio:toi-gian');
  await page.route(/\/assets\/toi-gian-[\w-]+\.js/, (r) => r.abort());
  await page.goto(`/t/${slug}`);
  await expect(page.getByText('Không tải được thiệp, thử lại sau nhé')).toBeVisible();
  await page.goto('/mau/invio/toi-gian?fullscreen=1');
  await expect(page.getByText('Không tải được mẫu, tải lại trang nhé.')).toBeVisible();
});

test('editor loads the newly chosen template and its field support', async ({ page, request }) => {
  const slug = await wedding(request, 'thu-tay');
  await page.goto(`/soan/${slug}`);
  await expect(page.locator('[data-theme="thu-tay"]').first()).toBeVisible();
  const saved = await (await request.get(`/api/weddings/${slug}`)).json();
  expect((await request.patch(`/api/weddings/${slug}`, { data: { baseRevision: saved.revision, changes: { template: 'invio:tap-chi' } } })).ok()).toBeTruthy();
  await page.reload();
  await expect(page.locator('[data-reference-template="tap-chi"]')).toBeVisible();
});

for (const template of ['invio:huong-cang', 'invio:hy-su-vintage', 'invio:tap-chi']) {
  test(`album photos wait until the guest scrolls near them ${template}`, async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const slug = await wedding(request, template, 13);
    const got = new Set<string>();
    page.on('request', (r) => { if (r.url().includes('/uploads/')) got.add(r.url()); });
    await page.goto(`/t/${slug}`);
    await expect(page.locator('.card-shell')).toBeVisible();
    await page.waitForTimeout(1500);
    expect(got.size).toBeLessThan(8);
    await opened(page);
    await expect(page.locator('.scroll-locked')).toHaveCount(0, { timeout: 15_000 });
    await page.keyboard.press('Shift'); // dừng tự cuộn
    // Cuộn từng đoạn: ảnh lọt vào màn hình phải nạp xong, không để ô trống.
    for (let step = 0; step < 40; step++) {
      const end = await page.evaluate(() => { const s = document.querySelector('.ref-shell')!; s.scrollBy({ top: 500, behavior: 'instant' }); return s.scrollTop + s.clientHeight >= s.scrollHeight - 2; });
      await expect.poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.card-shell img[src*="/uploads/"]')].filter((i) => { const r = i.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && !i.complete; }).length), { timeout: 3000 }).toBe(0);
      if (end) break;
    }
    expect(got.size).toBe(13);
  });
}

import fs from 'node:fs';
import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { demoWedding } from '../../src/lib/defaults';
import { BACKGROUND_CATALOG } from '../../src/slideshow/catalog.generated';
import { referenceScenes } from '../../src/led/reference/registry';

// Bản build production chỉ được tải tài nguyên từ chính server; mọi request ra ngoài bị chặn và ghi lại.
type Generated = { assets: { kind: string; sourceUrl: string; localUrl: string }[]; catalog: { templates: { items: { id: string }[] } } };
const generated = JSON.parse(fs.readFileSync(new URL('../../src/assets/reference.generated.json', import.meta.url), 'utf8')) as Generated;
const TEMPLATE_IDS = generated.catalog.templates.items.map(t => t.id);
const BLOCKED = /(^|\.)invio\.click$|^fonts\.(googleapis|gstatic)\.com$|google-analytics\.com$|googletagmanager\.com$|cloudflareinsights\.com$|doubleclick\.net$|facebook\.net$|hotjar\.com$|clarity\.ms$|segment\.(io|com)$|plausible\.io$|sentry\.io$/;

type Guard = { blocked: string[]; external: string[] };
async function guardNetwork(context: BrowserContext, baseURL: string): Promise<Guard> {
  const origin = new URL(baseURL).origin;
  const guard: Guard = { blocked: [], external: [] };
  await context.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    const u = new URL(url);
    if (u.origin === origin) return route.continue();
    (BLOCKED.test(u.hostname) ? guard.blocked : guard.external).push(url);
    return route.abort('blockedbyclient');
  });
  return guard;
}

// Cuộn hết trang (cả khung cuộn con) để kích hoạt ảnh/iframe lazy.
async function scrollThrough(page: Page) {
  for (let step = 0; step < 40; step++) {
    const more = await page.evaluate(() => {
      let moved = false;
      const els = [document.scrollingElement, ...Array.from(document.querySelectorAll<HTMLElement>('*')).filter(e => e.scrollHeight > e.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(e).overflowY))];
      for (const el of els) {
        if (!el) continue;
        const before = el.scrollTop;
        el.scrollTop = before + Math.max(400, el.clientHeight * 0.9);
        if (el.scrollTop !== before) moved = true;
      }
      return moved;
    });
    await page.waitForTimeout(60);
    if (!more) break;
  }
  // Khung cuộn có thể không lộ ra qua overflow — đưa thẳng từng phần tử tải lười vào khung nhìn
  await page.evaluate(async () => {
    const frame = () => new Promise(r => requestAnimationFrame(r));
    const els = Array.from(document.querySelectorAll('img, video, iframe, section')).slice(0, 150);
    for (const el of els) { el.scrollIntoView({ block: 'center' }); await frame(); }
    for (const el of Array.from(document.querySelectorAll('iframe'))) { el.scrollIntoView({ block: 'center' }); await frame(); }
  });
  await page.waitForTimeout(400);
}

const localVideo = (file: string) => generated.assets.find(a => a.kind === 'video' && a.sourceUrl.endsWith(file))?.localUrl;

const CHUNKS = 3;
for (let chunk = 0; chunk < CHUNKS; chunk++) {
  test(`production_uses_local_reference_assets: mẫu thiệp tham chiếu phần ${chunk + 1}/${CHUNKS}`, async ({ page, context, baseURL }) => {
    test.setTimeout(90_000);
    expect(TEMPLATE_IDS).toHaveLength(41);
    const guard = await guardNetwork(context, baseURL!);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    for (const id of TEMPLATE_IDS.filter((_, i) => i % CHUNKS === chunk)) {
      await page.goto(`/mau/invio/${id}?fullscreen=1`);
      await expect(page.locator(`[data-reference-template="${id}"]`)).toBeVisible();
      await scrollThrough(page);
    }
    expect(guard.blocked).toEqual([]);
    expect(guard.external).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('production_uses_local_reference_assets: 11 video nền trình chiếu', async ({ page, context, baseURL, request }) => {
  test.setTimeout(90_000);
  expect(BACKGROUND_CATALOG).toHaveLength(11);
  const guard = await guardNetwork(context, baseURL!);
  const slug = `net-ss-${Date.now()}`;
  expect((await request.post('/api/weddings', { data: { ...demoWedding(), slug } })).ok()).toBeTruthy();
  await page.goto(`/trinh-chieu/${slug}`);
  await page.getByText('Hiệu ứng và nền').click();
  const select = page.getByLabel('Video nền');
  for (const bg of BACKGROUND_CATALOG) {
    const url = localVideo(bg.videoFile);
    expect(url, `video nền ${bg.id} có bản cục bộ`).toBeTruthy();
    const loaded = page.waitForRequest(r => r.url().endsWith(url!), { timeout: 15_000 });
    await select.selectOption(bg.id);
    await loaded;
  }
  expect(guard.blocked).toEqual([]);
  expect(guard.external).toEqual([]);
});

test('production_uses_local_reference_assets: 3 mẫu LED tham chiếu (trình sửa + màn chiếu)', async ({ page, context, baseURL, request }) => {
  test.setTimeout(90_000);
  expect(referenceScenes).toHaveLength(3);
  const guard = await guardNetwork(context, baseURL!);
  for (const scene of referenceScenes) {
    const slug = `net-led-${scene.id.replace(/\W/g, '-')}-${Date.now()}`;
    expect((await request.post('/api/weddings', { data: { ...demoWedding(), slug, led: { scene: scene.id } } })).ok()).toBeTruthy();
    // Trình sửa: ảnh xem trước (bản nhẹ) của cả 3 mẫu
    const previews = Promise.all(referenceScenes.map(s => page.waitForRequest(r => r.url().endsWith(s.preview), { timeout: 15_000 })));
    await page.goto(`/led/${slug}`);
    await previews;
    await expect(page.getByRole('button', { name: `${scene.name} Mẫu tham chiếu` })).toBeVisible();
    // Màn chiếu: hiệu ứng dựng bằng shader nguồn (không phát MP4 thu sẵn); chỉ cần canvas chạy và không gọi ra ngoài.
    const videoRequests: string[] = [];
    page.on('request', r => { if (r.url().endsWith(scene.video)) videoRequests.push(r.url()); });
    await page.goto(`/led/${slug}/chieu`);
    await expect(page.locator('canvas[aria-label="Màn hình LED"]')).toBeVisible();
    await page.waitForTimeout(1500);
    expect(videoRequests, 'màn chiếu dùng renderer hiệu ứng, không dùng MP4 làm cảnh chính').toEqual([]);
  }
  expect(guard.blocked).toEqual([]);
  expect(guard.external).toEqual([]);
});

test('production_uses_local_reference_assets: bản đồ và chia sẻ chỉ mở khi bấm', async ({ page, context, baseURL, request }) => {
  test.setTimeout(60_000);
  const guard = await guardNetwork(context, baseURL!);
  const slug = `net-guest-${Date.now()}`;
  expect((await request.post('/api/weddings', { data: { ...demoWedding(), slug } })).ok()).toBeTruthy();

  // Trang khách: cuộn hết thiệp, không request ngoài, không iframe bản đồ tự tải
  await page.goto(`/t/${slug}`);
  await scrollThrough(page);
  expect(guard.blocked).toEqual([]);
  expect(guard.external).toEqual([]);
  await expect(page.locator('iframe[src*="google."]')).toHaveCount(0);
  const mapLinks = page.locator('a[href^="https://www.google.com/maps"]');
  expect(await mapLinks.count()).toBeGreaterThan(0);
  for (const a of await mapLinks.all()) await expect(a).toHaveAttribute('target', '_blank');
  expect(new URL(page.url()).pathname).toBe(`/t/${slug}`);

  // Trang quản lý: nút chia sẻ là liên kết thường, không tải SDK
  await page.goto(`/quan-ly/${slug}`);
  await scrollThrough(page);
  expect(guard.blocked).toEqual([]);
  expect(guard.external).toEqual([]);

  // Chỉ khi bấm mới mở Google Maps (tab mới, bị chặn trong test)
  await page.goto(`/t/${slug}`);
  const link = page.locator('a[href^="https://www.google.com/maps"]').last();
  await link.scrollIntoViewIfNeeded();
  expect(guard.external).toEqual([]);
  const popup = context.waitForEvent('page');
  await link.dispatchEvent('click');
  await popup;
  await expect.poll(() => guard.external.some(u => u.startsWith('https://www.google.com/maps'))).toBe(true);
  expect(new URL(page.url()).pathname).toBe(`/t/${slug}`);

  // Bản đồ nhúng chỉ tải sau khi khách bấm nút xem bản đồ
  guard.external.length = 0;
  const show = page.getByRole('button', { name: 'Bấm để xem bản đồ' });
  await show.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  expect(guard.external).toEqual([]);
  await show.dispatchEvent('click');
  await expect(page.locator('iframe[title="Bản đồ"]')).toHaveAttribute('src', /^https:\/\/www\.google\.com\/maps/);
  await expect.poll(() => guard.external.some(u => u.startsWith('https://www.google.com/maps'))).toBe(true);
  expect(guard.blocked).toEqual([]);
});

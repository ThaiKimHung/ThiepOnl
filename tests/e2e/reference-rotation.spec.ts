import { test, expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { readReferenceTemplates } from '../../scripts/lib/reference-templates.mjs';
import fs from 'node:fs';
import { demoWedding } from '../../src/lib/defaults';

const json = (path: string) => JSON.parse(fs.readFileSync(path, 'utf8'));
const heroes = readReferenceTemplates() as Record<string, { data: { photos: { groom: string; bride: string; album: string[] } } }>;
const assets = json('src/assets/reference.generated.json') as { assets: { sourceUrl: string; localUrl: string }[] };

/*
 * Widget xoay ảnh của nhung-hy (quạt + album, chung nhịp) và o-liu (từng ô hẹn giờ riêng).
 * Đồng hồ trang bị dừng từ trước khi tải: mọi mốc thời gian tính từ lúc dựng thiệp, tiến bằng runFor.
 */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGM4oWEDAALoAS2IQFllAAAAAElFTkSuQmCC';
async function upload(request: APIRequestContext) {
  const res = await request.post('/api/upload?ext=png', { headers: { 'content-type': 'image/png' }, data: Buffer.from(PNG, 'base64') });
  expect(res.ok()).toBeTruthy();
  return (await res.json()).url as string;
}
async function create(request: APIRequestContext, template: string, photos: number) {
  const w = demoWedding(`invio:${template}`);
  w.slug = `rot-${template}-${Date.now()}-${Math.floor(Math.random() * 1e4)}`;
  w.music.enabled = false;
  w.groom.photo = await upload(request);
  w.bride.photo = await upload(request);
  w.gallery = [];
  for (let i = 0; i < photos; i++) w.gallery.push(await upload(request));
  w.cover = w.gallery[0];
  expect((await request.post('/api/weddings', { data: w })).ok()).toBeTruthy();
  return { url: `/t/${w.slug}`, groom: w.groom.photo, bride: w.bride.photo, album: w.gallery };
}

/** Ảnh demo cục bộ tương ứng đường dẫn demo của nguồn. */
function local(path: string) {
  const name = path.replace(/\?.*$/, '');
  const found = assets.assets.find((a) => new URL(a.sourceUrl, 'https://invio.click').pathname === name);
  expect(found, name).toBeTruthy();
  return found!.localUrl;
}
function demo(id: 'nhung-hy' | 'o-liu') {
  const p = heroes[id].data.photos;
  return { url: `/mau/invio/${id}?fullscreen=1`, groom: local(p.groom), bride: local(p.bride), album: p.album.map(local) };
}

async function open(page: Page, id: string, url: string) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install({ time: new Date('2026-11-01T08:00:00Z') });
  await page.clock.pauseAt(new Date('2026-11-01T08:00:10Z'));
  await page.goto(url);
  const card = page.locator(`[data-reference-template="${id}"]`);
  await expect(card.locator('[data-opener]')).toBeVisible();
  await card.locator('[data-opener]').first().click({ force: true });
  await expect(card.locator('[data-opener]')).toHaveCount(0);
  await page.keyboard.press('Shift'); // huỷ lượt tự cuộn đang chờ
  return card;
}
/** Đợi IntersectionObserver giao kết quả (không phụ thuộc đồng hồ giả). */
async function settle(page: Page) {
  await page.evaluate(() => new Promise<void>((resolve) => { const io = new IntersectionObserver(() => { io.disconnect(); resolve(); }); io.observe(document.body); }));
  await page.waitForTimeout(250);
}
async function show(page: Page, target: Locator) {
  await target.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior }));
  await expect(target).toBeInViewport({ ratio: 0.5 });
  await settle(page);
}

/** Đồng hồ của bài thử: nhảy tới mốc tuyệt đối (ms từ lúc dựng thiệp). */
function timeline(page: Page) {
  let now = 0;
  return async (at: number) => { expect(at).toBeGreaterThanOrEqual(now); await page.clock.runFor(at - now); now = at; };
}

const srcs = (tiles: Locator) => tiles.locator('img').evaluateAll((els) => els.map((e) => e.getAttribute('src')));
const flashing = (tiles: Locator) => tiles.evaluateAll((els) => els.flatMap((e, i) => (/style_flashOn__/.test(e.querySelector('span[class*="style_flash__"]')!.className) ? [i] : [])));
const zIndexes = (tiles: Locator) => tiles.evaluateAll((els) => els.map((e) => (e as HTMLElement).style.zIndex));

/**
 * Một nhịp nháy bắt đầu ở mốc `at`: trước đó chưa nháy; tại mốc chỉ ô `slot` nháy, ảnh còn cũ;
 * +280ms đổi ảnh (vẫn nháy); +560ms tắt.
 */
async function flashAt(go: (t: number) => Promise<void>, tiles: Locator, at: number, slot: number, next: string) {
  await go(at - 1);
  const before = await srcs(tiles);
  expect(await flashing(tiles)).toEqual([]);
  await go(at);
  await expect.poll(() => flashing(tiles)).toEqual([slot]);
  await go(at + 279);
  expect(await srcs(tiles)).toEqual(before);
  await go(at + 280);
  const after = before.map((s, i) => (i === slot ? next : s));
  await expect.poll(() => srcs(tiles)).toEqual(after);
  expect(await flashing(tiles)).toEqual([slot]);
  await go(at + 559);
  expect(await flashing(tiles)).toEqual([slot]);
  await go(at + 560);
  await expect.poll(() => flashing(tiles)).toEqual([]);
  expect(await srcs(tiles)).toEqual(after);
}

for (const kind of ['preview', 'wedding'] as const) {
  test(`nhung_hy_fan_and_album_rotate_like_source_${kind}`, async ({ page, request }) => {
    const data = kind === 'preview' ? demo('nhung-hy') : await create(request, 'nhung-hy', 8);
    const fanPool = [data.groom, data.bride, ...data.album];
    const card = await open(page, 'nhung-hy', data.url);
    const fan = card.locator('.style_fan__nefzy');
    const fanTiles = card.locator('.style_fanPh__V0M9H');
    const albumBox = card.locator('.style_album__Guguj');
    const albumTiles = albumBox.locator('figure');
    const fanStart = [0, 2, 4, 1].map((i) => fanPool[i]);
    const albumStart = data.album.slice(0, 4);
    await expect(fanTiles).toHaveCount(4);
    expect(await srcs(fanTiles)).toEqual(fanStart);
    expect(await srcs(albumTiles)).toEqual(albumStart);
    const go = timeline(page);

    // Cả hai khối còn ngoài khung nhìn: qua hai nhịp quạt và một nhịp album, không gì đổi.
    await expect(fan).not.toBeInViewport();
    await expect(albumBox).not.toBeInViewport();
    await go(2600);
    expect(await flashing(fanTiles)).toEqual([]);
    await go(3400);
    expect(await flashing(albumTiles)).toEqual([]);
    await go(5200 + 600);
    expect(await srcs(fanTiles)).toEqual(fanStart);
    expect(await srcs(albumTiles)).toEqual(albumStart);

    // Quạt vào khung nhìn: pool [chú rể, cô dâu, ...album], ảnh kế tiếp chưa hiện sau con trỏ 4 → 5, rồi 6.
    await show(page, fan);
    await expect(albumBox).not.toBeInViewport();
    await flashAt(go, fanTiles, 7800, 0, fanPool[5]);
    await expect(fanTiles.nth(0).locator('span')).toHaveClass('style_flash__kk2ej ');
    expect(await zIndexes(fanTiles)).toEqual(['1', '0', '0', '0']);
    await go(10400);
    await expect.poll(() => flashing(fanTiles)).toEqual([1]);
    // Lớp phủ nháy có CSS nguồn (opacity .8).
    await expect(fanTiles.nth(1).locator('span')).toHaveCSS('opacity', '0.8');
    await go(10400 + 560);
    await expect.poll(() => flashing(fanTiles)).toEqual([]);
    expect(await srcs(fanTiles)).toEqual([fanPool[5], fanPool[6], fanPool[4], fanPool[1]]);
    expect(await zIndexes(fanTiles)).toEqual(['1', '2', '0', '0']);
    expect(await srcs(albumTiles), 'album ngoài khung nhìn').toEqual(albumStart);

    // Album vào khung nhìn: nhịp 3400ms, bắt đầu từ ô 0 với ảnh album thứ 4; quạt (ngoài khung nhìn) đứng yên.
    await show(page, albumBox);
    await expect(fan).not.toBeInViewport();
    const fanNow = await srcs(fanTiles);
    await flashAt(go, albumTiles, 13600, 0, data.album[4]);
    await flashAt(go, albumTiles, 17000, 1, data.album[5]);
    expect(await srcs(fanTiles), 'quạt ngoài khung nhìn').toEqual(fanNow);
  });

  test(`o_liu_tiles_rotate_on_their_own_timers_${kind}`, async ({ page, request }) => {
    const data = kind === 'preview' ? demo('o-liu') : await create(request, 'o-liu', 8);
    const n = data.album.length;
    const card = await open(page, 'o-liu', data.url);
    const box = card.locator('.style_album__Cc7K6');
    const tiles = card.locator('.style_album__Cc7K6 figure, .style_album3__AGsDN figure');
    await expect(tiles).toHaveCount(5);
    const start = [1, 2, 3, 4, 5].map((i) => data.album[i]);
    expect(await srcs(tiles)).toEqual(start);
    const go = timeline(page);

    // Ngoài khung nhìn: qua mọi lần hẹn đầu (1,4s–5,9s), không gì đổi.
    await expect(box).not.toBeInViewport();
    for (const at of [1400, 2300, 3200, 4100, 5900]) { await go(at); expect(await flashing(tiles)).toEqual([]); }
    await go(6500);
    expect(await srcs(tiles)).toEqual(start);

    await show(page, box);
    for (const tile of await tiles.all()) await expect(tile).toBeInViewport({ ratio: 0.2 });
    // Nhịp thứ hai của từng ô = độ trễ + 5200ms; mỗi lần ảnh nhảy (i + 5) % n.
    const jump = (from: number) => data.album[(from + 5) % n];
    await flashAt(go, tiles, 1400 + 5200, 0, jump(1));
    await expect(tiles.nth(0).locator('span')).toHaveClass('style_flash__2Qzkw ');
    await flashAt(go, tiles, 2300 + 5200, 2, jump(3));
    await go(3200 + 5200);
    await expect.poll(() => flashing(tiles)).toEqual([1]);
    await expect(tiles.nth(1).locator('span')).toHaveCSS('opacity', '0.75');
    await go(3200 + 5200 + 560);
    await expect.poll(() => flashing(tiles)).toEqual([]);
    await flashAt(go, tiles, 4100 + 5200, 3, jump(4));
    await flashAt(go, tiles, 5900 + 5200, 4, jump(5));
    expect(await srcs(tiles)).toEqual([jump(1), jump(2), jump(3), jump(4), jump(5)]);
    await flashAt(go, tiles, 1400 + 2 * 5200, 0, jump((1 + 5) % n));
  });
}

const TILES = { 'nhung-hy': ['.style_fan__nefzy', '.style_album__Guguj'], 'o-liu': ['.style_album__Cc7K6'] } as const;
const SLOTS = { 'nhung-hy': '.style_fanPh__V0M9H, .style_album__Guguj figure', 'o-liu': '.style_album__Cc7K6 figure, .style_album3__AGsDN figure' } as const;
async function expectStill(page: Page, id: keyof typeof TILES, url: string) {
  const card = await open(page, id, url);
  const tiles = card.locator(SLOTS[id]);
  await expect(tiles.first()).toBeAttached();
  const before = await srcs(tiles);
  let now = 0;
  for (const selector of TILES[id]) {
    await show(page, card.locator(selector));
    // Bước nhỏ hơn thời gian nháy để không bỏ sót lớp flashOn.
    for (let i = 0; i < 28; i++, now += 500) {
      await page.clock.runFor(500);
      expect(await flashing(tiles), `${id} @${now + 500}ms`).toEqual([]);
    }
    expect(await srcs(tiles)).toEqual(before);
  }
}

test.describe('reduced motion', () => {
  for (const id of ['nhung-hy', 'o-liu'] as const) for (const kind of ['preview', 'wedding'] as const) {
    test(`${id}_does_not_rotate_with_reduced_motion_${kind}`, async ({ page, request }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const url = kind === 'preview' ? demo(id).url : (await create(request, id, 8)).url;
      await expectStill(page, id, url);
    });
  }
});

// Không có ảnh thì ẩn cả phần album như nguồn (features.album && photos.length > 0).
test('o-liu_hides_album_with_0_photos', async ({ page, request }) => {
  const card = await open(page, 'o-liu', (await create(request, 'o-liu', 0)).url);
  await expect(card.locator(SLOTS['o-liu'])).toHaveCount(0);
  await expect(card.locator('[class*="style_secAlbum__"]')).toHaveCount(0);
});

// Không đủ ảnh để xoay quạt và album của nhung-hy; o-liu dừng khi có dưới hai ảnh.
for (const [id, photos] of [['nhung-hy', 2], ['o-liu', 1]] as const) {
  test(`${id}_does_not_rotate_with_${photos}_photos`, async ({ page, request }) => {
    await expectStill(page, id, (await create(request, id, photos)).url);
  });
}

// Đủ 5 ảnh cho 5 ô thì vẫn nháy như nguồn; bước +5 trở lại cùng ảnh khi pool có 5 ảnh.
test('o_liu_rotates_with_5_photos', async ({ page, request }) => {
  const data = await create(request, 'o-liu', 5);
  const card = await open(page, 'o-liu', data.url);
  const box = card.locator('.style_album__Cc7K6');
  const tiles = card.locator(SLOTS['o-liu']);
  await expect(tiles).toHaveCount(5);
  expect((await srcs(tiles))[0]).toBe(data.album[1]);
  await show(page, box);
  await flashAt(timeline(page), tiles, 1400, 0, data.album[1]);
});

// Thiệp thật ít ảnh hơn số ô (khác nguồn, cố ý): bớt ô, mỗi ảnh hiện đúng một lần, lưới vẫn kín hàng và đứng yên.
for (const photos of [2, 3, 4]) {
  test(`o_liu_shows_each_of_${photos}_photos_once`, async ({ page, request }) => {
    const data = await create(request, 'o-liu', photos);
    const card = await open(page, 'o-liu', data.url);
    const tiles = card.locator(SLOTS['o-liu']);
    await expect(tiles).toHaveCount(photos);
    expect(await srcs(tiles)).toEqual(data.album);
    await expect(card.locator('.style_album3__AGsDN')).toHaveCount(photos > 2 ? 1 : 0);
    if (photos > 2) {
      const [box, ...row] = await Promise.all([card.locator('.style_album3__AGsDN').boundingBox(), ...(await card.locator('.style_album3__AGsDN figure').all()).map((f) => f.boundingBox())]);
      // Hàng dưới chia đều và kín bề ngang (trừ lề 6px hai bên).
      expect(Math.round(row.reduce((sum, r) => sum + r!.width, 0) + 6 * (row.length - 1))).toBeGreaterThanOrEqual(Math.round(box!.width) - 13);
    }
    await expectStill(page, 'o-liu', data.url);
  });
}

for (const photos of [1, 2, 3]) {
  test(`nhung_hy_album_shows_each_of_${photos}_photos_once`, async ({ page, request }) => {
    const data = await create(request, 'nhung-hy', photos);
    const card = await open(page, 'nhung-hy', data.url);
    const box = card.locator('.style_album__Guguj');
    const tiles = box.locator('figure');
    await expect(tiles).toHaveCount(photos);
    expect(await srcs(tiles)).toEqual(data.album);
    // Lưới không chừa ô trống: các ô phủ hết bề ngang khối album.
    const [outer, ...inner] = await Promise.all([box.boundingBox(), ...(await tiles.all()).map((f) => f.boundingBox())]);
    expect(Math.round(Math.max(...inner.map((r) => r!.x + r!.width)) - Math.min(...inner.map((r) => r!.x)))).toBe(Math.round(outer!.width));
    expect(new Set(inner.map((r) => Math.round(r!.y + r!.height))).size).toBeLessThanOrEqual(photos === 3 ? 2 : 1);
  });
}

for (const id of ['nhung-hy', 'o-liu'] as const) {
  test(`${id}_pauses_ticks_when_document_hidden_and_resumes_when_visible`, async ({ page }) => {
    const data = demo(id);
    const card = await open(page, id, data.url);
    const box = card.locator(id === 'nhung-hy' ? '.style_fan__nefzy' : '.style_album__Cc7K6');
    const tiles = card.locator(id === 'nhung-hy' ? '.style_fanPh__V0M9H' : SLOTS[id]);
    await show(page, box);
    const before = await srcs(tiles);
    await page.evaluate(() => Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }));
    const go = timeline(page);
    await go(id === 'nhung-hy' ? 2600 : 1400);
    expect(await flashing(tiles)).toEqual([]);
    await go(id === 'nhung-hy' ? 3160 : 1960);
    expect(await srcs(tiles)).toEqual(before);
    await page.evaluate(() => Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }));
    const next = id === 'nhung-hy' ? data.album[3] : data.album[6 % data.album.length];
    await flashAt(go, tiles, id === 'nhung-hy' ? 5200 : 6600, 0, next);
  });
}
